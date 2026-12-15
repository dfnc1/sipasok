from __future__ import annotations

import json
import warnings
from pathlib import Path
from typing import Any

import joblib
import numpy as np
from fastapi import HTTPException, status
from sklearn.exceptions import ConvergenceWarning
from sklearn.metrics import accuracy_score, confusion_matrix, precision_recall_fscore_support
from sklearn.model_selection import train_test_split
from sklearn.neural_network import MLPClassifier
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler
from sklearn.tree import DecisionTreeClassifier
from sqlalchemy import select, update
from sqlalchemy.orm import Session, joinedload

from app.models import Alternatif, EvaluasiModelML, HasilWP, Kriteria, Penilaian
from app.schemas.ml import (
    ClassMetricOut,
    EvaluasiListResponse,
    EvaluasiModelOut,
    ManualComparisonRow,
    PredictResponse,
    SimulasiNIMModelResult,
    SimulasiNIMResponse,
)

CLASSES = ["Utama", "Cadangan", "Skip"]
MIN_TRAINING_ROWS = 15

warnings.filterwarnings("ignore", category=ConvergenceWarning)


def _get_training_dataset(db: Session) -> tuple[list[str], np.ndarray, np.ndarray, list[dict[str, Any]]]:
    active_kriteria = list(
        db.scalars(
            select(Kriteria)
            .where(Kriteria.is_active.is_(True))
            .order_by(Kriteria.id_kriteria.asc())
        ).all()
    )
    if not active_kriteria:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Belum ada kriteria aktif.")

    feature_codes = [k.kode_kriteria for k in active_kriteria]
    kid_order = [k.id_kriteria for k in active_kriteria]

    hasil_rows = list(
        db.scalars(
            select(HasilWP)
            .options(
                joinedload(HasilWP.alternatif)
                .joinedload(Alternatif.penilaian_list)
                .joinedload(Penilaian.skala)
            )
            .order_by(HasilWP.id_alternatif.asc())
        )
        .unique()
        .all()
    )

    X_rows: list[list[float]] = []
    y_rows: list[str] = []
    meta_rows: list[dict[str, Any]] = []

    for h in hasil_rows:
        alt = h.alternatif
        score_by_kid = {p.skala.id_kriteria: p.skala.nilai_skala for p in alt.penilaian_list if p.skala}
        if not all(kid in score_by_kid for kid in kid_order):
            continue
        X_rows.append([float(score_by_kid[kid]) for kid in kid_order])
        y_rows.append(h.label_spk)
        meta_rows.append({
            "kode_tawaran": alt.kode_tawaran,
            "umkm_asal": alt.umkm_asal,
            "barang": alt.barang,
            "label_spk": h.label_spk,
            "keputusan_manual": alt.keputusan_manual,
        })

    if len(X_rows) < MIN_TRAINING_ROWS:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Minimal {MIN_TRAINING_ROWS} data hasil SPK WP lengkap diperlukan untuk melatih model ML (saat ini: {len(X_rows)}). Jalankan Hitung WP terlebih dahulu.",
        )

    return feature_codes, np.array(X_rows, dtype=float), np.array(y_rows), meta_rows


def _build_estimator(model_name: str, split_ratio: str, random_state: int):
    # Hyperparameters tuned from Google Colab experiment (sipasok_ml_best_config.json)
    if model_name == "MLP_Backprop":
        if split_ratio == "80:20":
            clf = MLPClassifier(
                solver="lbfgs",
                activation="tanh",
                hidden_layer_sizes=(16,),
                alpha=0.0001,
                max_iter=600,
                random_state=random_state,
            )
        else:
            clf = MLPClassifier(
                solver="lbfgs",
                activation="relu",
                hidden_layer_sizes=(32, 16),
                alpha=0.01,
                max_iter=600,
                random_state=random_state,
            )
        return Pipeline([("scaler", StandardScaler()), ("clf", clf)])

    criterion = "gini" if split_ratio == "80:20" else "entropy"
    return DecisionTreeClassifier(
        criterion=criterion,
        max_depth=None,
        min_samples_leaf=1,
        random_state=random_state,
    )


def _safe_stratified_split(X: np.ndarray, y: np.ndarray, test_size: float, random_state: int):
    unique, counts = np.unique(y, return_counts=True)
    stratify = y if (len(unique) >= 2 and int(counts.min()) >= 2) else None
    return train_test_split(X, y, test_size=test_size, random_state=random_state, stratify=stratify)


def _compute_metrics(y_true: np.ndarray, y_pred: np.ndarray) -> dict[str, Any]:
    acc = float(accuracy_score(y_true, y_pred))
    p_mac, r_mac, f1_mac, _ = precision_recall_fscore_support(
        y_true, y_pred, average="macro", zero_division=0
    )
    p_cls, r_cls, f1_cls, sup_cls = precision_recall_fscore_support(
        y_true, y_pred, labels=CLASSES, average=None, zero_division=0
    )
    cm = confusion_matrix(y_true, y_pred, labels=CLASSES).tolist()
    per_class = {
        cls: {
            "precision": round(float(p_cls[i]), 4),
            "recall": round(float(r_cls[i]), 4),
            "f1": round(float(f1_cls[i]), 4),
            "support": int(sup_cls[i]),
        }
        for i, cls in enumerate(CLASSES)
    }
    return {
        "akurasi": round(acc, 4),
        "precision_macro": round(float(p_mac), 4),
        "recall_macro": round(float(r_mac), 4),
        "f1_macro": round(float(f1_mac), 4),
        "per_class": per_class,
        "cm": cm,
    }


def _artifact_path(artifact_dir: Path, id_evaluasi: int) -> Path:
    return artifact_dir / f"model_eval_{id_evaluasi}.joblib"


def _active_pointer_path(artifact_dir: Path) -> Path:
    return artifact_dir / "active_model.joblib"


def _serialize_eval(ev: EvaluasiModelML) -> EvaluasiModelOut:
    raw_per_class = json.loads(ev.per_class_metrics_json)
    per_class = {k: ClassMetricOut(**v) for k, v in raw_per_class.items()}
    cm_payload = json.loads(ev.confusion_matrix_json)
    if isinstance(cm_payload, dict):
        cm_matrix = cm_payload.get("matrix", [])
        cm_classes = cm_payload.get("classes", CLASSES)
    else:
        cm_matrix = cm_payload
        cm_classes = CLASSES
    feature_codes = json.loads(ev.feature_codes_json)
    return EvaluasiModelOut(
        id_evaluasi=ev.id_evaluasi,
        nama_model=ev.nama_model,
        split_ratio=ev.split_ratio,
        random_state=ev.random_state,
        akurasi=ev.akurasi,
        precision_macro=ev.precision_macro,
        recall_macro=ev.recall_macro,
        f1_macro=ev.f1_macro,
        per_class_metrics=per_class,
        confusion_matrix=cm_matrix,
        classes=cm_classes,
        akurasi_vs_manual=ev.akurasi_vs_manual,
        manual_count=ev.manual_count,
        feature_codes=feature_codes,
        is_active_model=ev.is_active_model,
        trained_at=ev.trained_at,
    )


def train_and_compare_models(
    db: Session,
    trained_by: int,
    artifact_dir: Path,
    random_state: int = 42,
) -> EvaluasiListResponse:
    feature_codes, X, y, meta_rows = _get_training_dataset(db)
    artifact_dir.mkdir(parents=True, exist_ok=True)

    manual_indices = [i for i, m in enumerate(meta_rows) if m["keputusan_manual"]]
    X_man = X[manual_indices] if manual_indices else None
    y_man = np.array([meta_rows[i]["keputusan_manual"] for i in manual_indices]) if manual_indices else None

    # Deactivate previously active rows
    db.execute(update(EvaluasiModelML).values(is_active_model=False))

    created_records: list[tuple[EvaluasiModelML, Any]] = []
    for split_ratio, test_size in [("70:30", 0.30), ("80:20", 0.20)]:
        X_tr, X_te, y_tr, y_te = _safe_stratified_split(X, y, test_size, random_state)
        for model_name in ("MLP_Backprop", "DecisionTree"):
            est = _build_estimator(model_name, split_ratio, random_state)
            est.fit(X_tr, y_tr)
            y_pred = est.predict(X_te)
            metrics = _compute_metrics(y_te, y_pred)

            akurasi_vs_manual: float | None = None
            manual_count = len(manual_indices)
            if X_man is not None and y_man is not None and manual_count > 0:
                pred_man = est.predict(X_man)
                akurasi_vs_manual = round(float(np.mean(pred_man == y_man)), 4)

            ev = EvaluasiModelML(
                nama_model=model_name,
                split_ratio=split_ratio,
                random_state=random_state,
                akurasi=metrics["akurasi"],
                precision_macro=metrics["precision_macro"],
                recall_macro=metrics["recall_macro"],
                f1_macro=metrics["f1_macro"],
                per_class_metrics_json=json.dumps(metrics["per_class"]),
                confusion_matrix_json=json.dumps({"classes": CLASSES, "matrix": metrics["cm"]}),
                akurasi_vs_manual=akurasi_vs_manual,
                manual_count=manual_count,
                feature_codes_json=json.dumps(feature_codes),
                is_active_model=False,
                trained_by=trained_by,
            )
            db.add(ev)
            db.flush()
            created_records.append((ev, est))

    # Pick best model by (f1_macro, akurasi, prefer MLP_Backprop on tie)
    best_ev, best_est = max(
        created_records,
        key=lambda pair: (
            pair[0].f1_macro,
            pair[0].akurasi,
            1 if pair[0].nama_model == "MLP_Backprop" else 0,
            1 if pair[0].split_ratio == "80:20" else 0,
        ),
    )
    best_ev.is_active_model = True
    db.commit()

    # Save artifacts strictly inside server-controlled MODEL_ARTIFACT_DIR
    for ev, est in created_records:
        payload = {
            "id_evaluasi": ev.id_evaluasi,
            "model_name": ev.nama_model,
            "split_ratio": ev.split_ratio,
            "feature_codes": feature_codes,
            "classes": CLASSES,
            "estimator": est,
        }
        joblib.dump(payload, _artifact_path(artifact_dir, ev.id_evaluasi))
        if ev.id_evaluasi == best_ev.id_evaluasi:
            joblib.dump(payload, _active_pointer_path(artifact_dir))

    return list_evaluasi_models(db, artifact_dir)


def set_active_model(db: Session, id_evaluasi: int, artifact_dir: Path) -> EvaluasiModelOut:
    ev = db.get(EvaluasiModelML, id_evaluasi)
    if ev is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Data evaluasi model tidak ditemukan.")

    src_path = _artifact_path(artifact_dir, id_evaluasi)
    if not src_path.is_file():
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Artefak model ini tidak lagi tersedia di server. Silakan jalankan Latih Ulang Model.",
        )

    db.execute(update(EvaluasiModelML).values(is_active_model=False))
    ev.is_active_model = True
    db.commit()
    db.refresh(ev)

    payload = joblib.load(src_path)
    joblib.dump(payload, _active_pointer_path(artifact_dir))
    return _serialize_eval(ev)


def list_evaluasi_models(db: Session, artifact_dir: Path) -> EvaluasiListResponse:
    rows = list(
        db.scalars(select(EvaluasiModelML).order_by(EvaluasiModelML.id_evaluasi.desc()).limit(20)).all()
    )
    items = [_serialize_eval(r) for r in rows]
    active = next((item for item in items if item.is_active_model), None)

    manual_rows: list[ManualComparisonRow] = []
    match_count = 0
    active_file = _active_pointer_path(artifact_dir)

    if active is not None and active_file.is_file():
        try:
            artifact = joblib.load(active_file)
            est = artifact["estimator"]
            art_codes: list[str] = artifact["feature_codes"]

            hasil_rows = list(
                db.scalars(
                    select(HasilWP)
                    .options(
                        joinedload(HasilWP.alternatif)
                        .joinedload(Alternatif.penilaian_list)
                        .joinedload(Penilaian.skala)
                    )
                    .order_by(HasilWP.id_alternatif.asc())
                )
                .unique()
                .all()
            )
            kode_by_kid = {k.id_kriteria: k.kode_kriteria for k in db.scalars(select(Kriteria)).all()}
            for h in hasil_rows:
                alt = h.alternatif
                if not alt.keputusan_manual:
                    continue
                score_by_kode = {
                    kode_by_kid[p.skala.id_kriteria]: p.skala.nilai_skala
                    for p in alt.penilaian_list
                    if p.skala and p.skala.id_kriteria in kode_by_kid
                }
                if not all(c in score_by_kode for c in art_codes):
                    continue
                vec = np.array([[float(score_by_kode[c]) for c in art_codes]])
                pred = str(est.predict(vec)[0])
                cocok = pred == alt.keputusan_manual
                if cocok:
                    match_count += 1
                manual_rows.append(
                    ManualComparisonRow(
                        kode_tawaran=alt.kode_tawaran,
                        umkm_asal=alt.umkm_asal,
                        barang=alt.barang,
                        label_spk=h.label_spk,
                        keputusan_manual=alt.keputusan_manual,
                        prediksi_model=pred,
                        cocok=cocok,
                    )
                )
        except Exception:
            manual_rows = []

    total_manual = len(manual_rows)
    manual_acc = round(match_count / total_manual, 4) if total_manual > 0 else None

    return EvaluasiListResponse(
        active_model=active,
        items=items,
        manual_comparison=manual_rows,
        manual_match_count=match_count,
        manual_total_count=total_manual,
        manual_accuracy=manual_acc,
    )


def run_simulasi_nim(db: Session, nim_last4: str) -> SimulasiNIMResponse:
    feature_codes, X, y, _meta = _get_training_dataset(db)
    random_state = int(nim_last4[-3:])
    d4 = int(nim_last4[-1])
    split_ratio, test_size = ("70:30", 0.30) if d4 % 2 == 0 else ("80:20", 0.20)

    X_tr, X_te, y_tr, y_te = _safe_stratified_split(X, y, test_size, random_state)
    results: list[SimulasiNIMModelResult] = []

    for model_name in ("MLP_Backprop", "DecisionTree"):
        est = _build_estimator(model_name, split_ratio, random_state)
        est.fit(X_tr, y_tr)
        y_pred = est.predict(X_te)
        m = _compute_metrics(y_te, y_pred)
        results.append(
            SimulasiNIMModelResult(
                nama_model=model_name,
                akurasi=m["akurasi"],
                precision_macro=m["precision_macro"],
                recall_macro=m["recall_macro"],
                f1_macro=m["f1_macro"],
                per_class_metrics={k: ClassMetricOut(**v) for k, v in m["per_class"].items()},
                confusion_matrix=m["cm"],
                classes=CLASSES,
            )
        )

    return SimulasiNIMResponse(
        nim_last4=nim_last4,
        random_state=random_state,
        split_ratio=split_ratio,
        train_size=len(X_tr),
        test_size=len(X_te),
        feature_codes=feature_codes,
        models=results,
    )


def predict_user_mode(
    db: Session,
    nilai_kriteria: dict[str, int],
    artifact_dir: Path,
) -> PredictResponse:
    active_file = _active_pointer_path(artifact_dir)
    if not active_file.is_file():
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Model ML belum dilatih. Minta Admin menjalankan Latih Model di halaman Evaluasi ML terlebih dahulu.",
        )

    active_kriteria = list(
        db.scalars(
            select(Kriteria)
            .where(Kriteria.is_active.is_(True))
            .order_by(Kriteria.id_kriteria.asc())
        ).all()
    )
    current_codes = [k.kode_kriteria for k in active_kriteria]

    artifact = joblib.load(active_file)
    model_codes: list[str] = artifact["feature_codes"]

    if current_codes != model_codes:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=(
                f"Daftar kriteria aktif ({', '.join(current_codes)}) berbeda dengan fitur model terakhir "
                f"({', '.join(model_codes)}). Minta Admin menjalankan Latih Ulang Model terlebih dahulu."
            ),
        )

    missing = [code for code in model_codes if code not in nilai_kriteria]
    if missing:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Nilai kriteria belum lengkap: {', '.join(missing)}.",
        )

    vec = np.array([[float(nilai_kriteria[code]) for code in model_codes]])
    est = artifact["estimator"]
    label = str(est.predict(vec)[0])
    raw_probs = est.predict_proba(vec)[0]
    est_classes = list(est.classes_)
    prob_map = {
        cls: round(float(raw_probs[est_classes.index(cls)]), 4) if cls in est_classes else 0.0
        for cls in CLASSES
    }

    return PredictResponse(
        label_prediksi=label,  # type: ignore[arg-type]
        probabilitas=prob_map,
        model_aktif=str(artifact["model_name"]),
        split_ratio=str(artifact["split_ratio"]),
        feature_codes=model_codes,
    )

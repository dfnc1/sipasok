from __future__ import annotations

import math
import time
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import joinedload

from app.core.config import Settings
from app.core.security import hash_password
from app.main import create_app
from app.models import Alternatif, Kriteria, Penilaian, User

TEST_SECRET = "ml-pipeline-test-secret-key-minimal-32-chars-2026"

BASE_CRITERIA = [
    ("C1", "Harga Bahan / Barang", "cost", 4.0),
    ("C2", "Minimal Beli", "cost", 3.5),
    ("C3", "Tempo / Sistem Bayar", "benefit", 2.0),
    ("C4", "Kecepatan Kirim", "benefit", 2.5),
    ("C5", "Kualitas, Retur & Expired", "benefit", 5.0),
    ("C6", "Stok Tersedia", "benefit", 3.0),
]

REAL_EXCEL_PATH = Path(__file__).resolve().parents[3] / "Lembar_Kunjungan_MultiUMKM_Lengkap (1).xlsx"


def _make_settings(tmp_path: Path) -> Settings:
    return Settings(
        jwt_secret_key=TEST_SECRET,
        jwt_algorithm="HS256",
        jwt_expire_minutes=60,
        database_url=f"sqlite:///{(tmp_path / 'ml_test.db').as_posix()}",
        allowed_origins=("http://localhost:3000",),
        max_upload_mb=5,
        model_artifact_dir=tmp_path / "models",
        app_debug=False,
        seed_admin_username="",
        seed_admin_password="",
    )


def _seed_roles(app) -> dict[str, int]:
    with app.state.session_factory() as db:
        admin = User(username="admin", password_hash=hash_password("AdminPass123!"), nama_lengkap="Admin", role="admin")
        penilai = User(username="penilai", password_hash=hash_password("PenilaiPass123!"), nama_lengkap="Penilai", role="penilai")
        pimpinan = User(username="pimpinan", password_hash=hash_password("PimpinanPass123!"), nama_lengkap="Pimpinan", role="pimpinan")
        db.add_all([admin, penilai, pimpinan])
        db.commit()
        return {"admin": admin.id_user, "penilai": penilai.id_user, "pimpinan": pimpinan.id_user}


def _login(client: TestClient, username: str, password: str) -> dict[str, str]:
    res = client.post("/api/auth/login", json={"username": username, "password": password})
    assert res.status_code == 200, res.text
    return {"Authorization": f"Bearer {res.json()['access_token']}"}


def _default_skala(prefix: str = "Skala") -> list[dict[str, object]]:
    return [{"nilai_skala": i, "keterangan": f"{prefix} {i}"} for i in range(1, 6)]


def _seed_base_criteria(client: TestClient, headers: dict[str, str]) -> list[dict]:
    created = []
    for kode, nama, jenis, bobot in BASE_CRITERIA:
        res = client.post(
            "/api/kriteria",
            headers=headers,
            json={
                "kode_kriteria": kode,
                "nama_kriteria": nama,
                "jenis": jenis,
                "bobot": bobot,
                "justifikasi": f"Justifikasi {kode}",
                "skala": _default_skala(kode),
            },
        )
        assert res.status_code == 201, res.text
        created.append(res.json())
    return created


def _seed_30_alternatives_and_wp(app, client: TestClient, admin_id: int, h_admin: dict[str, str]) -> None:
    patterns = [
        # 10 strong rows (Utama)
        ({"C1": 1, "C2": 1, "C3": 5, "C4": 5, "C5": 5, "C6": 5}, "Utama"),
        ({"C1": 2, "C2": 1, "C3": 5, "C4": 5, "C5": 5, "C6": 5}, "Utama"),
        ({"C1": 2, "C2": 1, "C3": 4, "C4": 5, "C5": 5, "C6": 5}, "Utama"),
        ({"C1": 2, "C2": 2, "C3": 5, "C4": 5, "C5": 5, "C6": 4}, "Utama"),
        ({"C1": 3, "C2": 1, "C3": 5, "C4": 5, "C5": 5, "C6": 5}, None),
        ({"C1": 3, "C2": 1, "C3": 4, "C4": 5, "C5": 5, "C6": 5}, None),
        ({"C1": 2, "C2": 2, "C3": 4, "C4": 4, "C5": 5, "C6": 5}, None),
        ({"C1": 3, "C2": 1, "C3": 5, "C4": 4, "C5": 5, "C6": 4}, None),
        ({"C1": 2, "C2": 1, "C3": 4, "C4": 4, "C5": 5, "C6": 4}, None),
        ({"C1": 3, "C2": 1, "C3": 5, "C4": 5, "C5": 4, "C6": 5}, None),
        # 10 medium rows (Cadangan)
        ({"C1": 3, "C2": 3, "C3": 4, "C4": 4, "C5": 4, "C6": 4}, "Cadangan"),
        ({"C1": 3, "C2": 3, "C3": 3, "C4": 4, "C5": 4, "C6": 4}, "Cadangan"),
        ({"C1": 4, "C2": 2, "C3": 4, "C4": 4, "C5": 4, "C6": 3}, "Cadangan"),
        ({"C1": 3, "C2": 3, "C3": 4, "C4": 3, "C5": 4, "C6": 3}, "Cadangan"),
        ({"C1": 4, "C2": 3, "C3": 4, "C4": 4, "C5": 4, "C6": 4}, None),
        ({"C1": 3, "C2": 4, "C3": 4, "C4": 4, "C5": 4, "C6": 3}, None),
        ({"C1": 4, "C2": 3, "C3": 3, "C4": 3, "C5": 4, "C6": 4}, None),
        ({"C1": 3, "C2": 3, "C3": 3, "C4": 3, "C5": 4, "C6": 3}, None),
        ({"C1": 4, "C2": 2, "C3": 3, "C4": 3, "C5": 3, "C6": 4}, None),
        ({"C1": 3, "C2": 4, "C3": 3, "C4": 4, "C5": 3, "C6": 4}, None),
        # 10 weak rows (Skip)
        ({"C1": 5, "C2": 4, "C3": 2, "C4": 2, "C5": 2, "C6": 2}, "Skip"),
        ({"C1": 5, "C2": 5, "C3": 2, "C4": 2, "C5": 2, "C6": 2}, "Skip"),
        ({"C1": 4, "C2": 5, "C3": 2, "C4": 2, "C5": 2, "C6": 1}, "Skip"),
        ({"C1": 5, "C2": 5, "C3": 1, "C4": 1, "C5": 1, "C6": 1}, "Skip"),
        ({"C1": 4, "C2": 5, "C3": 2, "C4": 1, "C5": 2, "C6": 2}, None),
        ({"C1": 5, "C2": 4, "C3": 1, "C4": 2, "C5": 2, "C6": 2}, None),
        ({"C1": 5, "C2": 5, "C3": 2, "C4": 1, "C5": 1, "C6": 2}, None),
        ({"C1": 4, "C2": 4, "C3": 1, "C4": 2, "C5": 2, "C6": 1}, None),
        ({"C1": 5, "C2": 4, "C3": 2, "C4": 1, "C5": 1, "C6": 1}, None),
        ({"C1": 5, "C2": 5, "C3": 1, "C4": 2, "C5": 1, "C6": 1}, None),
    ]

    with app.state.session_factory() as db:
        krit_list = list(db.scalars(select(Kriteria).options(joinedload(Kriteria.skala_list))).unique().all())
        skala_lookup = {
            (k.kode_kriteria, s.nilai_skala): s.id_skala
            for k in krit_list
            for s in k.skala_list
        }
        for idx, (scores, manual) in enumerate(patterns, start=1):
            alt = Alternatif(
                kode_tawaran=f"SUP-{idx:02d}",
                umkm_asal="UM-01" if idx <= 15 else "UM-02",
                barang=f"Bahan-{idx:02d}",
                kode_supplier=f"SP-{idx:02d}",
                keputusan_manual=manual,
            )
            db.add(alt)
            db.flush()
            for kode, nilai in scores.items():
                db.add(
                    Penilaian(
                        id_alternatif=alt.id_alternatif,
                        id_skala=skala_lookup[(kode, nilai)],
                        id_penilai=admin_id,
                    )
                )
        db.commit()

    wp_res = client.post("/api/wp/hitung", headers=h_admin)
    assert wp_res.status_code == 200, wp_res.text
    assert wp_res.json()["total_alternatif_terhitung"] == 30


def test_train_four_models_manual_comparison_and_switch_active(tmp_path: Path) -> None:
    app = create_app(_make_settings(tmp_path))
    with TestClient(app) as client:
        ids = _seed_roles(app)
        h_admin = _login(client, "admin", "AdminPass123!")
        _seed_base_criteria(client, h_admin)
        _seed_30_alternatives_and_wp(app, client, ids["admin"], h_admin)

        t0 = time.perf_counter()
        res = client.post("/api/ml/train", headers=h_admin, json={"random_state": 42})
        elapsed = time.perf_counter() - t0
        assert res.status_code == 200, res.text
        assert elapsed < 5.0

        body = res.json()
        assert len(body["items"]) == 4
        assert body["active_model"] is not None
        active_items = [it for it in body["items"] if it["is_active_model"]]
        assert len(active_items) == 1
        assert active_items[0]["id_evaluasi"] == body["active_model"]["id_evaluasi"]

        combos = {(it["nama_model"], it["split_ratio"]) for it in body["items"]}
        assert combos == {
            ("MLP_Backprop", "70:30"),
            ("MLP_Backprop", "80:20"),
            ("DecisionTree", "70:30"),
            ("DecisionTree", "80:20"),
        }

        for it in body["items"]:
            assert it["classes"] == ["Utama", "Cadangan", "Skip"]
            assert len(it["confusion_matrix"]) == 3
            assert all(len(row) == 3 for row in it["confusion_matrix"])
            assert set(it["per_class_metrics"].keys()) == {"Utama", "Cadangan", "Skip"}
            assert it["feature_codes"] == ["C1", "C2", "C3", "C4", "C5", "C6"]
            assert it["manual_count"] == 12
            assert it["akurasi_vs_manual"] is not None

        assert body["manual_total_count"] == 12
        assert len(body["manual_comparison"]) == 12
        assert body["manual_accuracy"] is not None

        # Switch active model to another evaluation id
        other = next(it for it in body["items"] if not it["is_active_model"])
        sw = client.post(f"/api/ml/active/{other['id_evaluasi']}", headers=h_admin)
        assert sw.status_code == 200, sw.text
        assert sw.json()["id_evaluasi"] == other["id_evaluasi"]
        assert sw.json()["is_active_model"] is True

        # Non-existent evaluation id returns 404
        assert client.post("/api/ml/active/999999", headers=h_admin).status_code == 404


def test_predict_user_mode_without_weights_and_validation(tmp_path: Path) -> None:
    app = create_app(_make_settings(tmp_path))
    with TestClient(app) as client:
        ids = _seed_roles(app)
        h_admin = _login(client, "admin", "AdminPass123!")
        h_penilai = _login(client, "penilai", "PenilaiPass123!")
        _seed_base_criteria(client, h_admin)
        _seed_30_alternatives_and_wp(app, client, ids["admin"], h_admin)

        # Before training -> 400
        pre = client.post(
            "/api/ml/predict",
            headers=h_penilai,
            json={"nilai_kriteria": {"C1": 2, "C2": 1, "C3": 5, "C4": 5, "C5": 5, "C6": 5}},
        )
        assert pre.status_code == 400

        assert client.post("/api/ml/train", headers=h_admin).status_code == 200

        # Predict requires only criterion scores (no weights)
        t0 = time.perf_counter()
        pred = client.post(
            "/api/ml/predict",
            headers=h_penilai,
            json={"nilai_kriteria": {"c1": 2, "c2": 1, "c3": 5, "c4": 5, "c5": 5, "c6": 5}},
        )
        elapsed = time.perf_counter() - t0
        assert pred.status_code == 200, pred.text
        assert elapsed < 1.0
        pbody = pred.json()
        assert pbody["label_prediksi"] in {"Utama", "Cadangan", "Skip"}
        assert set(pbody["probabilitas"].keys()) == {"Utama", "Cadangan", "Skip"}
        assert math.isclose(sum(pbody["probabilitas"].values()), 1.0, abs_tol=1e-2)
        assert pbody["feature_codes"] == ["C1", "C2", "C3", "C4", "C5", "C6"]

        # Missing feature -> 400
        miss = client.post(
            "/api/ml/predict",
            headers=h_penilai,
            json={"nilai_kriteria": {"C1": 2, "C2": 1, "C3": 5}},
        )
        assert miss.status_code == 400

        # Out-of-range score -> 422
        bad = client.post(
            "/api/ml/predict",
            headers=h_penilai,
            json={"nilai_kriteria": {"C1": 6, "C2": 1, "C3": 5, "C4": 5, "C5": 5, "C6": 5}},
        )
        assert bad.status_code == 422


def test_ten_minute_demo_add_c7_conflict_then_retrain(tmp_path: Path) -> None:
    app = create_app(_make_settings(tmp_path))
    with TestClient(app) as client:
        ids = _seed_roles(app)
        h_admin = _login(client, "admin", "AdminPass123!")
        _seed_base_criteria(client, h_admin)
        _seed_30_alternatives_and_wp(app, client, ids["admin"], h_admin)

        assert client.post("/api/ml/train", headers=h_admin).status_code == 200

        # Step 1: Lecturer asks to add dynamic criterion C7
        c7_res = client.post(
            "/api/kriteria",
            headers=h_admin,
            json={
                "kode_kriteria": "C7",
                "nama_kriteria": "Kebersihan Kemasan",
                "jenis": "benefit",
                "bobot": 3.0,
                "skala": _default_skala("Kebersihan"),
            },
        )
        assert c7_res.status_code == 201, c7_res.text
        c7_id = c7_res.json()["id_kriteria"]

        # Step 2: Predict must fail-closed with 409 Conflict until model is retrained
        conflict = client.post(
            "/api/ml/predict",
            headers=h_admin,
            json={"nilai_kriteria": {"C1": 2, "C2": 1, "C3": 5, "C4": 5, "C5": 5, "C6": 5, "C7": 4}},
        )
        assert conflict.status_code == 409

        # Step 3: Fill default C7 ratings, recompute WP, retrain ML
        bulk = client.post(
            "/api/penilaian/bulk-default",
            headers=h_admin,
            json={"id_kriteria": c7_id, "nilai_skala": 4, "only_missing": True},
        )
        assert bulk.status_code == 200, bulk.text
        assert bulk.json()["diisi"] == 30

        assert client.post("/api/wp/hitung", headers=h_admin).status_code == 200
        retrain = client.post("/api/ml/train", headers=h_admin)
        assert retrain.status_code == 200, retrain.text
        assert "C7" in retrain.json()["active_model"]["feature_codes"]

        # Step 4: Predict succeeds with C7 included
        ok = client.post(
            "/api/ml/predict",
            headers=h_admin,
            json={"nilai_kriteria": {"C1": 2, "C2": 1, "C3": 5, "C4": 5, "C5": 5, "C6": 5, "C7": 4}},
        )
        assert ok.status_code == 200, ok.text
        assert "C7" in ok.json()["feature_codes"]


def test_simulasi_nim_even_odd_and_non_mutating(tmp_path: Path) -> None:
    app = create_app(_make_settings(tmp_path))
    with TestClient(app) as client:
        ids = _seed_roles(app)
        h_admin = _login(client, "admin", "AdminPass123!")
        _seed_base_criteria(client, h_admin)
        _seed_30_alternatives_and_wp(app, client, ids["admin"], h_admin)

        train_body = client.post("/api/ml/train", headers=h_admin).json()
        active_before = train_body["active_model"]["id_evaluasi"]
        count_before = len(train_body["items"])

        # Even last digit -> 70:30
        even_res = client.post("/api/ml/simulasi-nim", headers=h_admin, json={"nim_last4": "0124"})
        assert even_res.status_code == 200, even_res.text
        even_body = even_res.json()
        assert even_body["random_state"] == 124
        assert even_body["split_ratio"] == "70:30"
        assert even_body["train_size"] + even_body["test_size"] == 30
        assert [m["nama_model"] for m in even_body["models"]] == ["MLP_Backprop", "DecisionTree"]

        # Odd last digit -> 80:20
        odd_res = client.post("/api/ml/simulasi-nim", headers=h_admin, json={"nim_last4": "0123"})
        assert odd_res.status_code == 200, odd_res.text
        odd_body = odd_res.json()
        assert odd_body["random_state"] == 123
        assert odd_body["split_ratio"] == "80:20"
        assert odd_body["train_size"] + odd_body["test_size"] == 30

        # Invalid NIM format -> 422
        assert client.post("/api/ml/simulasi-nim", headers=h_admin, json={"nim_last4": "12ab"}).status_code == 422
        assert client.post("/api/ml/simulasi-nim", headers=h_admin, json={"nim_last4": "123"}).status_code == 422

        # Active model and persisted evaluations must remain untouched
        after = client.get("/api/ml/evaluasi", headers=h_admin).json()
        assert after["active_model"]["id_evaluasi"] == active_before
        assert len(after["items"]) == count_before


def test_ml_rbac_enforcement(tmp_path: Path) -> None:
    app = create_app(_make_settings(tmp_path))
    with TestClient(app) as client:
        ids = _seed_roles(app)
        h_admin = _login(client, "admin", "AdminPass123!")
        h_penilai = _login(client, "penilai", "PenilaiPass123!")
        h_pimpinan = _login(client, "pimpinan", "PimpinanPass123!")
        _seed_base_criteria(client, h_admin)
        _seed_30_alternatives_and_wp(app, client, ids["admin"], h_admin)

        # Unauthenticated -> 401
        assert client.post("/api/ml/train").status_code == 401
        assert client.get("/api/ml/evaluasi").status_code == 401
        assert client.post("/api/ml/simulasi-nim", json={"nim_last4": "0189"}).status_code == 401
        assert client.post("/api/ml/predict", json={"nilai_kriteria": {"C1": 3}}).status_code == 401

        trained = client.post("/api/ml/train", headers=h_admin).json()
        eval_id = trained["items"][0]["id_evaluasi"]
        sample_scores = {"nilai_kriteria": {"C1": 3, "C2": 1, "C3": 5, "C4": 5, "C5": 5, "C6": 5}}

        # Penilai: forbidden on train/evaluasi/active, allowed on simulasi-nim & predict
        assert client.post("/api/ml/train", headers=h_penilai).status_code == 403
        assert client.get("/api/ml/evaluasi", headers=h_penilai).status_code == 403
        assert client.post(f"/api/ml/active/{eval_id}", headers=h_penilai).status_code == 403
        assert client.post("/api/ml/simulasi-nim", headers=h_penilai, json={"nim_last4": "0189"}).status_code == 200
        assert client.post("/api/ml/predict", headers=h_penilai, json=sample_scores).status_code == 200

        # Pimpinan: forbidden on train/active, allowed on evaluasi, simulasi-nim & predict
        assert client.post("/api/ml/train", headers=h_pimpinan).status_code == 403
        assert client.post(f"/api/ml/active/{eval_id}", headers=h_pimpinan).status_code == 403
        assert client.get("/api/ml/evaluasi", headers=h_pimpinan).status_code == 200
        assert client.post("/api/ml/simulasi-nim", headers=h_pimpinan, json={"nim_last4": "0189"}).status_code == 200
        assert client.post("/api/ml/predict", headers=h_pimpinan, json=sample_scores).status_code == 200


@pytest.mark.skipif(not REAL_EXCEL_PATH.is_file(), reason="Dataset Excel final tidak berada di parent folder.")
def test_real_61_row_dataset_matches_colab_benchmark(tmp_path: Path) -> None:
    app = create_app(_make_settings(tmp_path))
    with TestClient(app) as client:
        _seed_roles(app)
        h_admin = _login(client, "admin", "AdminPass123!")

        with REAL_EXCEL_PATH.open("rb") as fh:
            imp = client.post(
                "/api/alternatif/import-excel",
                headers=h_admin,
                files={
                    "file": (
                        REAL_EXCEL_PATH.name,
                        fh.read(),
                        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
                    )
                },
            )
        assert imp.status_code == 200, imp.text

        wp = client.post("/api/wp/hitung", headers=h_admin)
        assert wp.status_code == 200, wp.text
        assert wp.json()["total_alternatif_terhitung"] == 61

        ml = client.post("/api/ml/train", headers=h_admin, json={"random_state": 42})
        assert ml.status_code == 200, ml.text
        body = ml.json()

        assert body["active_model"]["nama_model"] == "MLP_Backprop"
        assert body["active_model"]["split_ratio"] == "80:20"
        assert body["manual_total_count"] == 12
        assert body["manual_match_count"] == 9
        assert math.isclose(body["manual_accuracy"], 0.75, abs_tol=1e-4)

        by_key = {(it["nama_model"], it["split_ratio"]): it for it in body["items"]}
        assert math.isclose(by_key[("MLP_Backprop", "80:20")]["akurasi"], 1.0, abs_tol=1e-4)
        assert math.isclose(by_key[("MLP_Backprop", "80:20")]["f1_macro"], 1.0, abs_tol=1e-4)
        assert math.isclose(by_key[("DecisionTree", "80:20")]["akurasi"], 1.0, abs_tol=1e-4)
        assert math.isclose(by_key[("MLP_Backprop", "70:30")]["akurasi"], 0.9474, abs_tol=1e-4)
        assert math.isclose(by_key[("MLP_Backprop", "70:30")]["f1_macro"], 0.9373, abs_tol=1e-4)
        assert math.isclose(by_key[("MLP_Backprop", "70:30")]["akurasi_vs_manual"], 0.8333, abs_tol=1e-4)
        assert math.isclose(by_key[("DecisionTree", "70:30")]["akurasi"], 0.9474, abs_tol=1e-4)

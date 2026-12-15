from __future__ import annotations

from fastapi import APIRouter, Depends, Request
from sqlalchemy.orm import Session

from app.core.logging import log_security_event
from app.core.security import get_current_user, require_roles
from app.database import get_db
from app.models import User
from app.schemas.ml import (
    EvaluasiListResponse,
    EvaluasiModelOut,
    PredictRequest,
    PredictResponse,
    SimulasiNIMRequest,
    SimulasiNIMResponse,
    TrainRequest,
)
from app.services.ml_service import (
    list_evaluasi_models,
    predict_user_mode,
    run_simulasi_nim,
    set_active_model,
    train_and_compare_models,
)

router = APIRouter(tags=["Machine Learning & Prediksi"])


@router.post("/ml/train", response_model=EvaluasiListResponse)
def train_models_endpoint(
    request: Request,
    body: TrainRequest | None = None,
    admin: User = Depends(require_roles("admin")),
    db: Session = Depends(get_db),
) -> EvaluasiListResponse:
    rs = body.random_state if body is not None else 42
    result = train_and_compare_models(
        db=db,
        trained_by=admin.id_user,
        artifact_dir=request.app.state.settings.model_artifact_dir,
        random_state=rs,
    )
    log_security_event(
        "model_trained",
        actor_id=admin.id_user,
        random_state=rs,
        active_model=result.active_model.nama_model if result.active_model else None,
    )
    return result


@router.get("/ml/evaluasi", response_model=EvaluasiListResponse)
def get_ml_evaluations(
    request: Request,
    _user: User = Depends(require_roles("admin", "pimpinan")),
    db: Session = Depends(get_db),
) -> EvaluasiListResponse:
    return list_evaluasi_models(db, request.app.state.settings.model_artifact_dir)


@router.post("/ml/active/{id_evaluasi}", response_model=EvaluasiModelOut)
def switch_active_model(
    id_evaluasi: int,
    request: Request,
    admin: User = Depends(require_roles("admin")),
    db: Session = Depends(get_db),
) -> EvaluasiModelOut:
    updated = set_active_model(db, id_evaluasi, request.app.state.settings.model_artifact_dir)
    log_security_event(
        "model_active_switched",
        actor_id=admin.id_user,
        id_evaluasi=id_evaluasi,
        nama_model=updated.nama_model,
    )
    return updated


@router.post("/ml/simulasi-nim", response_model=SimulasiNIMResponse)
def simulasi_nim_endpoint(
    body: SimulasiNIMRequest,
    _user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> SimulasiNIMResponse:
    return run_simulasi_nim(db, body.nim_last4)


@router.post("/ml/predict", response_model=PredictResponse)
def predict_endpoint(
    body: PredictRequest,
    request: Request,
    _user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> PredictResponse:
    return predict_user_mode(
        db=db,
        nilai_kriteria=body.nilai_kriteria,
        artifact_dir=request.app.state.settings.model_artifact_dir,
    )

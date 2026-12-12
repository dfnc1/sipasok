from __future__ import annotations

import math
from pathlib import Path

from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import joinedload

from app.core.config import Settings
from app.core.security import hash_password
from app.main import create_app
from app.models import Alternatif, Kriteria, Penilaian, User

TEST_SECRET = "wp-engine-test-secret-key-minimal-32-chars-2026"

BASE_CRITERIA = [
    ("C1", "Harga Bahan / Barang", "cost", 4.0),
    ("C2", "Minimal Beli", "cost", 3.5),
    ("C3", "Tempo / Sistem Bayar", "benefit", 2.0),
    ("C4", "Kecepatan Kirim", "benefit", 2.5),
    ("C5", "Kualitas, Retur & Expired", "benefit", 5.0),
    ("C6", "Stok Tersedia", "benefit", 3.0),
]


def _make_settings(tmp_path: Path) -> Settings:
    return Settings(
        jwt_secret_key=TEST_SECRET,
        jwt_algorithm="HS256",
        jwt_expire_minutes=60,
        database_url=f"sqlite:///{(tmp_path / 'wp_test.db').as_posix()}",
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


def _insert_alternatives(app, penilai_id: int, rows: list[tuple[str, str, dict[str, int]]]) -> None:
    with app.state.session_factory() as db:
        krit_list = list(db.scalars(select(Kriteria).options(joinedload(Kriteria.skala_list))).unique().all())
        skala_lookup = {
            (k.kode_kriteria, s.nilai_skala): s.id_skala
            for k in krit_list
            for s in k.skala_list
        }
        for kode_tawaran, barang, scores in rows:
            alt = Alternatif(kode_tawaran=kode_tawaran, umkm_asal="UM-01", barang=barang, kode_supplier=kode_tawaran)
            db.add(alt)
            db.flush()
            for kode, nilai in scores.items():
                db.add(
                    Penilaian(
                        id_alternatif=alt.id_alternatif,
                        id_skala=skala_lookup[(kode, nilai)],
                        id_penilai=penilai_id,
                    )
                )
        db.commit()


def test_wp_calculation_weights_ties_and_tertile_labels(tmp_path: Path) -> None:
    app = create_app(_make_settings(tmp_path))
    with TestClient(app) as client:
        ids = _seed_roles(app)
        h_admin = _login(client, "admin", "AdminPass123!")
        h_penilai = _login(client, "penilai", "PenilaiPass123!")
        h_pimpinan = _login(client, "pimpinan", "PimpinanPass123!")

        _seed_base_criteria(client, h_admin)

        # 6 alternatives including an exact tie at rank #1 so competition ranking (1, 1, 3, 4, 5, 6) is verified
        _insert_alternatives(
            app,
            ids["penilai"],
            [
                ("SUP-01", "Ayam", {"C1": 3, "C2": 1, "C3": 5, "C4": 5, "C5": 5, "C6": 5}),
                ("SUP-02", "Garam", {"C1": 3, "C2": 1, "C3": 5, "C4": 5, "C5": 5, "C6": 5}),
                ("SUP-03", "Minyak", {"C1": 3, "C2": 2, "C3": 4, "C4": 4, "C5": 4, "C6": 4}),
                ("SUP-04", "Tepung", {"C1": 4, "C2": 3, "C3": 3, "C4": 3, "C5": 4, "C6": 3}),
                ("SUP-05", "Cabe", {"C1": 5, "C2": 4, "C3": 2, "C4": 2, "C5": 2, "C6": 2}),
                ("SUP-06", "Gula", {"C1": 5, "C2": 5, "C3": 1, "C4": 1, "C5": 1, "C6": 1}),
            ],
        )

        # Penilai triggers WP calculation
        res = client.post("/api/wp/hitung", headers=h_penilai)
        assert res.status_code == 200, res.text
        body = res.json()

        # Verify normalized signed weights for (4.0, 3.5, 2.0, 2.5, 5.0, 3.0) -> total 20.0
        norm_map = {k["kode_kriteria"]: k["bobot_norm"] for k in body["kriteria_aktif"]}
        assert math.isclose(sum(abs(v) for v in norm_map.values()), 1.0, rel_tol=1e-5)
        assert norm_map["C1"] == -0.2
        assert norm_map["C2"] == -0.175
        assert norm_map["C5"] == 0.25

        assert body["total_alternatif_terhitung"] == 6
        assert body["total_alternatif_belum_lengkap"] == 0
        assert math.isclose(body["sum_vektor_v"], 1.0, abs_tol=1e-5)

        # Competition ranking: SUP-01 & SUP-02 tie at #1, next is #3
        ranks = [(it["kode_tawaran"], it["peringkat"], it["label_spk"]) for it in body["items"]]
        assert ranks[0][1] == 1 and ranks[1][1] == 1
        assert ranks[2][1] == 3
        assert body["ringkasan_label"] == {"Utama": 2, "Cadangan": 2, "Skip": 2}

        # Pimpinan can read persisted WP results
        read_res = client.get("/api/wp/hasil", headers=h_pimpinan)
        assert read_res.status_code == 200
        assert len(read_res.json()["items"]) == 6


def test_dynamic_weight_update_and_new_c7_criterion_demo_flow(tmp_path: Path) -> None:
    app = create_app(_make_settings(tmp_path))
    with TestClient(app) as client:
        ids = _seed_roles(app)
        h_admin = _login(client, "admin", "AdminPass123!")

        created = _seed_base_criteria(client, h_admin)
        c1_id = created[0]["id_kriteria"]

        _insert_alternatives(
            app,
            ids["admin"],
            [
                ("SUP-01", "Ayam", {"C1": 2, "C2": 1, "C3": 5, "C4": 5, "C5": 5, "C6": 5}),
                ("SUP-02", "Minyak", {"C1": 4, "C2": 2, "C3": 3, "C4": 3, "C5": 4, "C6": 4}),
                ("SUP-03", "Tepung", {"C1": 5, "C2": 4, "C3": 2, "C4": 2, "C5": 2, "C6": 2}),
            ],
        )

        # 1. Update weight of C1 (4.0 -> 5.0) and recalculate
        upd = client.put(f"/api/kriteria/{c1_id}", headers=h_admin, json={"bobot": 5.0})
        assert upd.status_code == 200
        wp1 = client.post("/api/wp/hitung", headers=h_admin).json()
        assert math.isclose(wp1["sum_vektor_v"], 1.0, abs_tol=1e-5)
        c1_norm = next(k["bobot_norm"] for k in wp1["kriteria_aktif"] if k["kode_kriteria"] == "C1")
        assert math.isclose(c1_norm, -5.0 / 21.0, abs_tol=1e-5)

        # 2. Add dynamic 7th criterion C7 + 5 scales without changing schema/code
        c7_res = client.post(
            "/api/kriteria",
            headers=h_admin,
            json={
                "kode_kriteria": "c7",
                "nama_kriteria": "Kebersihan Kemasan",
                "jenis": "benefit",
                "bobot": 3.0,
                "skala": _default_skala("Kebersihan"),
            },
        )
        assert c7_res.status_code == 201
        c7_body = c7_res.json()
        assert c7_body["kode_kriteria"] == "C7"
        assert len(c7_body["skala_list"]) == 5

        # Assign C7 ratings directly in DB and verify WP includes C7
        with app.state.session_factory() as db:
            skala_4 = next(s["id_skala"] for s in c7_body["skala_list"] if s["nilai_skala"] == 4)
            alts = db.scalars(select(Alternatif)).all()
            for alt in alts:
                db.add(Penilaian(id_alternatif=alt.id_alternatif, id_skala=skala_4, id_penilai=ids["admin"]))
            db.commit()

        wp2 = client.post("/api/wp/hitung", headers=h_admin)
        assert wp2.status_code == 200
        wp2_body = wp2.json()
        active_codes = [k["kode_kriteria"] for k in wp2_body["kriteria_aktif"]]
        assert active_codes == ["C1", "C2", "C3", "C4", "C5", "C6", "C7"]
        assert all("C7" in it["nilai_kriteria"] for it in wp2_body["items"])
        assert math.isclose(wp2_body["sum_vektor_v"], 1.0, abs_tol=1e-5)


def test_delete_kriteria_unused_vs_referenced_and_update_skala(tmp_path: Path) -> None:
    app = create_app(_make_settings(tmp_path))
    with TestClient(app) as client:
        ids = _seed_roles(app)
        h_admin = _login(client, "admin", "AdminPass123!")

        created = _seed_base_criteria(client, h_admin)
        c1 = created[0]
        c6 = created[5]

        # Duplicate kode_kriteria rejected with 409
        dup = client.post(
            "/api/kriteria",
            headers=h_admin,
            json={
                "kode_kriteria": "C1",
                "nama_kriteria": "Duplikat",
                "jenis": "cost",
                "bobot": 2.0,
                "skala": _default_skala("Dup"),
            },
        )
        assert dup.status_code == 409

        # Update one skala_penilaian label
        first_skala_id = c1["skala_list"][0]["id_skala"]
        sk_res = client.put(
            f"/api/skala/{first_skala_id}",
            headers=h_admin,
            json={"keterangan": "Paling murah + bonus"},
        )
        assert sk_res.status_code == 200
        assert sk_res.json()["keterangan"] == "Paling murah + bonus"

        # Unused criterion C6 is hard-deleted
        del_unused = client.delete(f"/api/kriteria/{c6['id_kriteria']}", headers=h_admin)
        assert del_unused.status_code == 200
        assert del_unused.json()["action"] == "deleted"

        # Referenced criterion C1 is safely deactivated instead of hard-deleted
        _insert_alternatives(app, ids["admin"], [("SUP-01", "Ayam", {"C1": 3})])
        del_used = client.delete(f"/api/kriteria/{c1['id_kriteria']}", headers=h_admin)
        assert del_used.status_code == 200
        assert del_used.json()["action"] == "deactivated"

        active_list = client.get("/api/kriteria?active_only=true", headers=h_admin).json()
        assert all(k["kode_kriteria"] != "C1" for k in active_list)


def test_spk_rbac_enforcement(tmp_path: Path) -> None:
    app = create_app(_make_settings(tmp_path))
    with TestClient(app) as client:
        _seed_roles(app)
        h_admin = _login(client, "admin", "AdminPass123!")
        h_penilai = _login(client, "penilai", "PenilaiPass123!")
        h_pimpinan = _login(client, "pimpinan", "PimpinanPass123!")

        created = _seed_base_criteria(client, h_admin)
        c1_id = created[0]["id_kriteria"]
        skala_id = created[0]["skala_list"][0]["id_skala"]

        # Unauthenticated blocked with 401
        assert client.get("/api/kriteria").status_code == 401
        assert client.post("/api/wp/hitung").status_code == 401

        # Penilai can read criteria but cannot mutate criteria/scales
        assert client.get("/api/kriteria", headers=h_penilai).status_code == 200
        assert client.post(
            "/api/kriteria",
            headers=h_penilai,
            json={"kode_kriteria": "C9", "nama_kriteria": "Uji", "jenis": "benefit", "bobot": 1.0, "skala": _default_skala()},
        ).status_code == 403
        assert client.put(f"/api/kriteria/{c1_id}", headers=h_penilai, json={"bobot": 5.0}).status_code == 403
        assert client.delete(f"/api/kriteria/{c1_id}", headers=h_penilai).status_code == 403
        assert client.put(f"/api/skala/{skala_id}", headers=h_penilai, json={"keterangan": "Hack"}).status_code == 403

        # Pimpinan cannot trigger WP calculation (403)
        assert client.post("/api/wp/hitung", headers=h_pimpinan).status_code == 403
        assert client.get("/api/wp/hasil", headers=h_pimpinan).status_code == 200

# -*- coding: utf-8 -*-
"""Prueba: modo automático busca en subcarpetas, ffmpeg faltante no explota y la pantalla tiene lo nuevo."""

import os
import sys

import cv2
import numpy as np

DIR_HERRAMIENTA = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
if DIR_HERRAMIENTA not in sys.path:
    sys.path.insert(0, DIR_HERRAMIENTA)

import app
import exportador_video


def test_resolver_binario_ffmpeg_devuelve_texto_o_none():
    r = exportador_video.resolver_binario_ffmpeg("ffmpeg")
    assert r is None or isinstance(r, str)


def test_sin_ffmpeg_no_explota(tmp_path, monkeypatch):
    monkeypatch.setattr(exportador_video, "resolver_binario_ffmpeg", lambda nombre="ffmpeg": None)
    ok = exportador_video.renderizar_corte_individual(str(tmp_path / "no.mp4"), 0.0, 1.0, str(tmp_path / "out.mp4"))
    assert ok is False
    res = exportador_video.comprimir_video_para_wfolio(
        str(tmp_path / "grande.mp4"), tamano_actual_bytes=600 * 1024 * 1024
    )
    assert res["exito"] is False
    assert res["wfolio_compatible"] is False


def test_modo_automatico_busca_en_subcarpetas_y_edita_fotos(tmp_path):
    entrada = tmp_path / "entrada"
    sub = entrada / "794ND750"
    sub.mkdir(parents=True)
    img = np.zeros((240, 320, 3), dtype=np.uint8)
    for y in range(0, 240, 20):
        for x in range(0, 320, 20):
            img[y:y + 20, x:x + 20] = 200 if (x // 20 + y // 20) % 2 == 0 else 60
    ruta_foto = str(sub / "DSC_0001.jpg")
    cv2.imwrite(ruta_foto, img)

    res = app.ejecutar_modo_automatico(str(entrada), carpeta_salida=str(tmp_path / "salida"), fiesta_nombre="Prueba")
    assert res["fotos_xmp"] is not None
    assert res["fotos_xmp"]["total"] == 1
    assert os.path.exists(os.path.splitext(ruta_foto)[0] + ".xmp")
    # Sin videos no se puede armar el video final y lo dice con claridad
    assert res["ok"] is False
    assert "No se pudo armar el video" in app.ESTADO_AUTOMATICO["mensaje"]


def test_pantalla_tiene_las_opciones_nuevas():
    h = app.HTML_INTERFAZ
    for clave in ("tab-automatico", "/api/automatico/ejecutar", "input-estilo-xmp", "/api/fotos/preset-personas-lr"):
        assert clave in h
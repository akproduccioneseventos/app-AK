# -*- coding: utf-8 -*-
"""Pruebas completas del flujo de fotos estilo Aftershoot para AK Editor."""

import json
import os
import sys
import time
import xml.etree.ElementTree as ET

import cv2
import numpy as np

DIR_ACTUAL = os.path.dirname(os.path.abspath(__file__))
DIR_HERRAMIENTA = os.path.abspath(os.path.join(DIR_ACTUAL, ".."))
if DIR_HERRAMIENTA not in sys.path:
    sys.path.insert(0, DIR_HERRAMIENTA)

from fotos import (
    AJUSTES_BASE_ESCENAS,
    actualizar_o_crear_xmp,
    aprender_mi_estilo,
    buscar_fotos_en_carpeta,
    cargar_estilo_aprendido,
    detectar_caras,
    generar_preset_retoque_personas_lr,
    procesar_seleccion_fotos,
    resolver_ruta_xmp,
    simular_edicion_foto,
    volver_al_original,
)

CRS_NS = "http://ns.adobe.com/camera-raw-settings/1.0/"
XMP_NS = "http://ns.adobe.com/xap/1.0/"
RDF_DESC = ".//{http://www.w3.org/1999/02/22-rdf-syntax-ns#}Description"


def _crear_imagen_nitida(ancho: int = 320, alto: int = 240, valor_base: int = 128) -> np.ndarray:
    img = np.full((alto, ancho, 3), valor_base, dtype=np.uint8)
    for y in range(0, alto, 16):
        for x in range(0, ancho, 16):
            delta = 45 if (x // 16 + y // 16) % 2 == 0 else -45
            c = int(np.clip(valor_base + delta, 5, 250))
            img[y:y+16, x:x+16] = (c, c, c)
    cv2.line(img, (10, 10), (ancho - 10, alto - 10), (20, 20, 220), 2)
    cv2.line(img, (10, alto - 10), (ancho - 10, 10), (220, 20, 20), 2)
    return img


def _escribir_xmp(ruta_xmp: str, attrs_xmp: dict, attrs_crs: dict) -> None:
    root = ET.Element("{adobe:ns:meta/}xmpmeta")
    rdf = ET.SubElement(root, "{http://www.w3.org/1999/02/22-rdf-syntax-ns#}RDF")
    desc = ET.SubElement(rdf, "{http://www.w3.org/1999/02/22-rdf-syntax-ns#}Description")
    desc.set("{http://www.w3.org/1999/02/22-rdf-syntax-ns#}about", "")
    for k, v in attrs_xmp.items():
        desc.set(f"{{{XMP_NS}}}{k}", str(v))
    for k, v in attrs_crs.items():
        desc.set(f"{{{CRS_NS}}}{k}", str(v))
    xml_str = ET.tostring(root, encoding="utf-8")
    with open(ruta_xmp, "wb") as f:
        f.write(b'<?xml version="1.0" encoding="UTF-8"?>\n')
        f.write(xml_str)


def test_buscar_fotos_en_carpeta_recursivo(tmp_path):
    sub_1 = tmp_path / "794ND750"
    sub_2 = tmp_path / "795ND750" / "dia2"
    sub_1.mkdir(parents=True)
    sub_2.mkdir(parents=True)

    f_cr3 = sub_1 / "IMG_0001.CR3"
    f_nef = sub_1 / "DSC_0002.nef"
    f_jpg = sub_2 / "FOTO_0003.JPG"
    f_ign = sub_2 / "notas.txt"
    f_xmp = sub_1 / "DSC_0002.xmp"

    for archivo in (f_cr3, f_nef, f_jpg, f_ign, f_xmp):
        archivo.write_bytes(b"test")

    encontradas = buscar_fotos_en_carpeta(str(tmp_path))
    esperadas = sorted([
        os.path.normpath(str(f_cr3)),
        os.path.normpath(str(f_nef)),
        os.path.normpath(str(f_jpg)),
    ])
    assert encontradas == esperadas
    assert len(encontradas) == len(set(encontradas))
    assert buscar_fotos_en_carpeta(str(tmp_path / "no_existe")) == []


def test_aprender_estilo_desde_xmp_y_aplicar_en_procesamiento(tmp_path):
    carpeta_xmp = tmp_path / "xmp_editados"
    sub_cam = carpeta_xmp / "794ND750"
    sub_cam.mkdir(parents=True)
    carpeta_salida = tmp_path / "estilo_salida"

    # Dos .xmp válidos con el estilo real del usuario
    _escribir_xmp(
        str(sub_cam / "foto_1.xmp"),
        {"Rating": "5", "Label": "Verde"},
        {
            "Exposure2012": "0.15",
            "Temperature": "4600",
            "Tint": "8",
            "Contrast2012": "24",
            "Highlights2012": "-60",
            "Shadows2012": "33",
            "Whites2012": "-63",
            "Blacks2012": "0",
            "Sharpness": "70",
            "SharpenRadius": "1.6",
            "SharpenDetail": "25",
            "SharpenEdgeMasking": "24",
            "LuminanceSmoothing": "30",
            "ColorNoiseReduction": "25",
            "LensProfileEnable": "1",
            "CameraProfile": "Adobe Standard",
        },
    )
    _escribir_xmp(
        str(sub_cam / "foto_2.xmp"),
        {"Rating": "4"},
        {
            "Exposure2012": "0.25",
            "Temperature": "4800",
            "Tint": "10",
            "Contrast2012": "28",
            "Highlights2012": "-56",
            "Shadows2012": "37",
            "Whites2012": "-59",
            "Blacks2012": "2",
            "Sharpness": "74",
            "SharpenRadius": "1.6",
            "SharpenDetail": "25",
            "SharpenEdgeMasking": "24",
            "LuminanceSmoothing": "30",
            "ColorNoiseReduction": "25",
            "LensProfileEnable": "1",
            "CameraProfile": "Adobe Standard",
        },
    )

    # .xmp rechazado (debe ignorarse)
    _escribir_xmp(
        str(sub_cam / "foto_rechazada.xmp"),
        {"Rating": "0", "Label": "Rechazada"},
        {"Contrast2012": "-99", "Highlights2012": "99", "CameraProfile": "Ignorar"},
    )
    # .ak_backup (debe ignorarse)
    _escribir_xmp(
        str(sub_cam / "foto_1.xmp.ak_backup"),
        {"Rating": "5"},
        {"Contrast2012": "-88", "Whites2012": "88"},
    )

    res_aprender = aprender_mi_estilo(
        carpeta_salida=str(carpeta_salida),
        ruta_carpeta_xmp=str(carpeta_xmp),
    )

    assert res_aprender["estilo_json"] is not None
    ajustes_base = res_aprender["estilo_json"]["ajustes_base"]
    assert ajustes_base["Contrast2012"] == 26.0
    assert ajustes_base["Highlights2012"] == -58.0
    assert ajustes_base["Shadows2012"] == 35.0
    assert ajustes_base["Whites2012"] == -61.0
    assert ajustes_base["Sharpness"] == 72.0
    assert res_aprender["estilo_json"]["camera_profile"] == "Adobe Standard"

    # Cargar estilo aprendido desde directorio y desde archivo
    cargado_dir = cargar_estilo_aprendido(str(carpeta_salida))
    cargado_file = cargar_estilo_aprendido(str(carpeta_salida / "estilo-ak.json"))
    assert cargado_dir is not None and cargado_file is not None
    assert cargado_dir["ajustes_base"]["Whites2012"] == -61.0

    # Procesar una foto aplicando el estilo aprendido
    ruta_foto = str(tmp_path / "evento.jpg")
    cv2.imwrite(ruta_foto, _crear_imagen_nitida())
    res_sel = procesar_seleccion_fotos(
        [ruta_foto],
        umbral_borrosa=30.0,
        ruta_estilo_aprendido=str(carpeta_salida),
        usar_estilo_aprendido=True,
    )
    assert res_sel["elegidas"] == 1

    tree = ET.parse(resolver_ruta_xmp(ruta_foto))
    desc = tree.find(RDF_DESC)
    assert desc is not None
    assert float(desc.get(f"{{{CRS_NS}}}Contrast2012")) == 26.0
    assert float(desc.get(f"{{{CRS_NS}}}Highlights2012")) == -58.0
    assert float(desc.get(f"{{{CRS_NS}}}Shadows2012")) == 35.0
    assert float(desc.get(f"{{{CRS_NS}}}Whites2012")) == -61.0
    assert desc.get(f"{{{CRS_NS}}}CameraProfile") == "Adobe Standard"

    # Verificar que AJUSTES_BASE_ESCENAS quedó calibrado al estilo real AK
    assert AJUSTES_BASE_ESCENAS["Salón noche"]["Contrast2012"] == 24
    assert AJUSTES_BASE_ESCENAS["Salón noche"]["Highlights2012"] == -60
    assert AJUSTES_BASE_ESCENAS["Salón noche"]["Whites2012"] == -63
    assert AJUSTES_BASE_ESCENAS["Salón noche"]["Sharpness"] == 70


def test_rafaga_ambas_quemadas_rechaza_ambas(tmp_path):
    ruta_q1 = str(tmp_path / "quemada_1.jpg")
    ruta_q2 = str(tmp_path / "quemada_2.jpg")

    img_quemada = np.full((240, 320, 3), 254, dtype=np.uint8)
    # Pequeñas líneas para evitar varianza exactamente cero pero manteniéndola > 95% quemada
    cv2.line(img_quemada, (10, 10), (40, 40), (210, 210, 210), 1)
    cv2.imwrite(ruta_q1, img_quemada)
    cv2.imwrite(ruta_q2, img_quemada)

    t_base = time.time()
    os.utime(ruta_q1, (t_base, t_base))
    os.utime(ruta_q2, (t_base + 0.5, t_base + 0.5))

    res = procesar_seleccion_fotos([ruta_q1, ruta_q2], usar_estilo_aprendido=False)
    assert res["elegidas"] == 0
    assert res["rechazadas"] == 2

    motivos = sorted(d["motivo_rechazo"] for d in res["detalles"])
    assert motivos == ["Quemada", "Quemada / Repetida"]


def test_preserva_hascrop_y_cropangle_previos_y_label_verde_y_volver_original(tmp_path):
    ruta_foto = str(tmp_path / "con_crop_previo.jpg")
    cv2.imwrite(ruta_foto, _crear_imagen_nitida(400, 300))

    ruta_xmp = str(tmp_path / "con_crop_previo.xmp")
    _escribir_xmp(
        ruta_xmp,
        {"Rating": "3"},
        {
            "HasCrop": "True",
            "CropAngle": "1.250000",
            "CropLeft": "0.100000",
            "CropTop": "0.100000",
            "CropRight": "0.900000",
            "CropBottom": "0.900000",
        },
    )

    actualizar_o_crear_xmp(
        ruta_foto=ruta_foto,
        rating=5,
        label="Verde",
        tiene_personas=False,
        crop_angle=3.4,
        crop_data={
            "CropLeft": 0.0,
            "CropTop": 0.0,
            "CropRight": 1.0,
            "CropBottom": 1.0,
        },
        parametros_develop={
            "Exposure2012": 0.3,
            "Sharpness": 70,
            "SharpenRadius": 1.6,
            "SharpenDetail": 25,
            "SharpenEdgeMasking": 24,
            "LuminanceSmoothing": 30,
            "ColorNoiseReduction": 25,
            "LensProfileEnable": 1,
            "CameraProfile": "Adobe Standard",
        },
    )

    tree = ET.parse(ruta_xmp)
    desc = tree.find(RDF_DESC)
    assert desc is not None
    # No se pisaron HasCrop ni CropAngle previos del dueño
    assert desc.get(f"{{{CRS_NS}}}CropAngle") == "1.250000"
    assert desc.get(f"{{{CRS_NS}}}HasCrop") == "True"
    assert desc.get(f"{{{CRS_NS}}}CropLeft") == "0.100000"
    assert desc.get(f"{{{CRS_NS}}}CropRight") == "0.900000"
    assert desc.get(f"{{{XMP_NS}}}Label") == "Verde"

    # Ahora probar Label="Verde" en procesar_seleccion_fotos y limpieza en volver_al_original sin backup
    ruta_foto2 = str(tmp_path / "sin_backup.jpg")
    cv2.imwrite(ruta_foto2, _crear_imagen_nitida(400, 300))
    res = procesar_seleccion_fotos([ruta_foto2], umbral_borrosa=30.0, usar_estilo_aprendido=False)
    assert res["elegidas"] == 1

    ruta_xmp2 = resolver_ruta_xmp(ruta_foto2)
    desc2 = ET.parse(ruta_xmp2).find(RDF_DESC)
    assert desc2.get(f"{{{XMP_NS}}}Label") == "Verde"
    assert desc2.get(f"{{{CRS_NS}}}Sharpness") == "70"

    assert volver_al_original(ruta_foto2) is True
    desc2_limpio = ET.parse(ruta_xmp2).find(RDF_DESC)
    for clave_esperada_borrada in (
        "Exposure2012",
        "Sharpness",
        "SharpenRadius",
        "SharpenDetail",
        "SharpenEdgeMasking",
        "LuminanceSmoothing",
        "ColorNoiseReduction",
        "LensProfileEnable",
        "CameraProfile",
        "HasCrop",
        "CropAngle",
        "CropLeft",
        "CropTop",
        "CropRight",
        "CropBottom",
    ):
        assert desc2_limpio.get(f"{{{CRS_NS}}}{clave_esperada_borrada}") is None


def test_generar_preset_retoque_personas_lr(tmp_path):
    ruta = generar_preset_retoque_personas_lr(carpeta_salida=str(tmp_path))
    assert os.path.basename(ruta) == "AK Retoque Personas LR16.xmp"
    assert os.path.exists(ruta)

    tree = ET.parse(ruta)
    desc = tree.find(RDF_DESC)
    assert desc is not None
    assert desc.get(f"{{{CRS_NS}}}PresetType") == "Normal"
    assert desc.get(f"{{{CRS_NS}}}Name") == "AK Retoque Personas LR16"
    assert desc.get(f"{{{CRS_NS}}}SupportsColor") == "True"
    assert desc.get(f"{{{CRS_NS}}}Clarity2012") == "-5"
    assert desc.get(f"{{{CRS_NS}}}Texture") == "-10"
    assert desc.get(f"{{{CRS_NS}}}Sharpness") == "65"
    assert desc.get(f"{{{CRS_NS}}}LuminanceSmoothing") == "35"
    assert desc.get(f"{{{CRS_NS}}}ColorNoiseReduction") == "25"


def test_simular_edicion_foto_completa_y_detectar_caras_luces_salon():
    img = _crear_imagen_nitida(200, 150)
    editada = simular_edicion_foto(
        img,
        exposure=0.2,
        temperature=4500.0,
        tint=10.0,
        texture=-10.0,
        clarity=-5.0,
        contrast=24.0,
        highlights=-60.0,
        shadows=33.0,
        vibrance=15.0,
        saturation=5.0,
        crop_angle=2.0,
        crop_data={"CropLeft": 0.1, "CropTop": 0.1, "CropRight": 0.9, "CropBottom": 0.9},
    )
    assert editada.dtype == np.uint8
    assert editada.shape == (120, 160, 3)

    # Rostro bajo tinte azulado extremo de luces de salón (B dominante)
    img_salon = np.full((240, 320, 3), (120, 35, 30), dtype=np.uint8)
    # Piel teñida de azul: sin balance falla YCrCb; con gray-world vuelve al rango de piel
    cv2.rectangle(img_salon, (110, 60), (210, 180), (220, 110, 115), -1)
    cv2.circle(img_salon, (140, 100), 8, (40, 20, 20), -1)
    cv2.circle(img_salon, (180, 100), 8, (40, 20, 20), -1)
    cv2.line(img_salon, (140, 145), (180, 145), (40, 20, 20), 4)
    caras = detectar_caras(img_salon)
    assert len(caras) >= 1

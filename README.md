# 레슨 반주기

피아노 반주 악보 사진을 연주되는 악보로 바꾸는 웹앱입니다. 사진과 악보는 쓰는 사람의 기기 안에서만 처리되고 저장됩니다.

- `index.html`, `score.js`, `player.js`, `view.js`, `editor.js`, `library.js`, `local.js`: 앱
- `reader.js`, `reader.py`, `tools/convert.py`: 사진 인식. `omr/homr.json`에 homr의 소스가 들어 있습니다.

## 사용한 것
- [homr](https://github.com/liebharc/homr) 1.0.0, AGPL-3.0 (추가 허가: `omr/homr.json`의 `LICENSE_EXCEPTION.md`). 인식 모델은 CC BY-SA 4.0이며, 가중치를 16비트로 줄여 담았습니다.
- [Pyodide](https://pyodide.org) MPL-2.0, [ONNX Runtime Web](https://onnxruntime.ai) MIT, NumPy, OpenCV, Pillow
- [Verovio](https://www.verovio.org) LGPL-3.0, [Pretendard](https://github.com/orioncactus/pretendard) OFL-1.1
- 피아노 소리 [Salamander Grand Piano](https://archive.org/details/SalamanderGrandPianoV3), Alexander Holm, CC BY 3.0, 편집함. 솔로 악기 VSCO 2 CE, CC0
- 예시 악보 [Mutopia Project](https://www.mutopiaproject.org)

이 저장소는 AGPL-3.0을 따릅니다(`LICENSE`).

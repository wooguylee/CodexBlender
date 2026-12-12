# Blender 5.3과 공식 MCP 연결 점검

2026-12-12. 이 PC에서 사용할 MCP를 조사하고 [Blender Lab의 공식 서버](https://www.blender.org/lab/mcp-server/)로 실제 연결을 확인했다. Blender 5.1 이상에서 별도 애드온과 서버를 사용하는 프로젝트다. 이 저장소의 브리찌는 별도의 로컬 제어 도구다.

## 권장 사용법

- **장면, 카메라, 화면 확인**에는 공식 MCP가 편리하다. 객체 구조와 작업 영역을 읽고 뷰포트 이미지로 확인할 수 있다. [공식 도구 목록](https://projects.blender.org/lab/blender_mcp/src/branch/main/readme_tools.rst)
- **원본 편집과 반복 제작**에는 [브리찌](../../README.md)의 작업 단위 백업, 스크립트 보존, 변경 후 저장 및 렌더를 활용한다. 두 경로 모두 Blender Python API를 쓸 수 있다. 같은 원본을 두 프로세스에서 동시에 저장하지 않는다.
- 빠른 검토에는 뷰포트 캡처를 먼저 쓴다. [v1.0.3 썸네일 도구](https://projects.blender.org/lab/blender_mcp/src/tag/v1.0.3/mcp/blmcp/tools/render_thumbnail_to_path_toolcode.py)는 긴 변을 320으로 설정하지만 이 PC에서 해당 장면으로 두 번 확인한 실제 PNG는 모두 1920×1080이었다. 렌더 비용이 중요하면 해상도와 샘플을 제작 스크립트에서 지정하고 출력 크기를 확인한다.
- 공식 서버가 임의 Python을 실행할 수 있어 작업 중에만 켜는 방식을 권장한다. 루프백 연결과 파일 복사만으로 운영체제 접근까지 차단되지는 않는다. 민감한 자료가 있으면 [Blender의 보안 안내](https://www.blender.org/lab/mcp-server/)를 참고해 별도 환경을 사용한다.

## 설치판 구분

| 선택지 | 확인한 내용 |
| --- | --- |
| [Blender Lab v1.0.3](https://projects.blender.org/lab/blender_mcp/releases) | 공식 소스의 `blmcp` 및 같은 태그의 `blender_mcp_addon`을 함께 사용했다. [Windows 설정](https://projects.blender.org/lab/blender_mcp/wiki/Setup)에서 설명하는 stdio 연결 방식이다. |
| [PyPI blender-mcp](https://pypi.org/project/blender-mcp/) | 이 PC의 전역 명령은 2.0.0 호환 패키지를 거쳐 커뮤니티판 `mcp-for-blender` 2.2.7로 연결된다. Blender 5.2용 사용자 폴더에도 커뮤니티 애드온이 있다. 둘 다 유지했다. |
| [MifBlender](https://github.com/mifsopo1/MifBlender) | 세분된 모델링·리깅 도구가 필요한 경우의 후보. 제작자가 Windows 5.3.0 테스트를 명시했다. 이 PC에서 직접 시험하지 않았다. |

## 이 PC의 점검 결과

Windows Blender 5.3.1, EEVEE, Layout. 브리찌로 조회한 원본과 공식 MCP로 연 디스크 복사본 모두 활성 장면은 `SC_Sea_v002`, 객체는 10개, 카메라는 `SC_Sea_Camera.001`이었다. 원본 SHA-256이 점검 전후 일치했다. 원본에 대한 저장, 사용자 애드온 설치, 전역 Codex 등록은 하지 않았다.

MCP가 노출한 26개 도구 중 아래 7개를 호출했다. 로컬 결과 폴더는 `outputs/blender-lab/20261212-122715-471752/`이며 `result.json`, `blender.log`, `viewport.png`, `preview.png`를 확인했다.

| 호출 | 확인한 결과 |
| --- | --- |
| `get_objects_summary`, `get_object_detail_summary` | 장면 계층과 활성 카메라 유형 |
| `get_screenshot_of_window_as_json`, `get_screenshot_of_area_as_image` | 작업 영역과 1049×684 뷰포트 캡처 |
| `execute_blender_code`, `get_python_api_docs` | 설치 버전과 객체 수를 읽는 Python 코드 실행, Camera API 문서 조회 |
| `render_thumbnail_to_path` | 바다 구조대 5종의 카메라 PNG 출력 |

점검과 별도로 격리한 프로젝트 복사본에서 `BLENDER_E2E=1`로 기존 테스트 58개가 통과했다. 다른 OS나 GPU, 모든 MCP 도구, 대규모 수정 및 장시간 렌더는 검증하지 않았다.

## 재현

이 PC는 준비되어 있다. 저장소 루트에서 아래 명령으로 점검한다. 렌더를 생략하려면 `--thumbnail`을 뺀다. 현재 파일에 3D 뷰가 필요하고 렌더 검사는 카메라와 PNG 출력 설정을 사용한다.

```powershell
& .runtime/blender-lab/mcp/.venv/Scripts/python.exe -I -X utf8 workflows/blender-lab/check.py --thumbnail
```

다른 PC에서 처음 준비할 때는 Git, uv, Python 3.13과 Blender가 필요하다. 아래 절차는 Blender Lab 소스를 프로젝트의 로컬 실행 폴더에 둔다. 패키지 이름만으로 설치하면 다른 배포판이 선택될 수 있다.

```powershell
git clone --depth 1 --branch v1.0.3 https://projects.blender.org/lab/blender_mcp.git .runtime/blender-lab
if ((git -C .runtime/blender-lab rev-parse HEAD) -ne '2cea8d566dde07fbac28a61d698909d69724e853') { throw 'Check Blender Lab version' }
uv sync --directory .runtime/blender-lab/mcp --python 3.13 --no-dev
```

`check.py`는 저장된 `scenes/current.blend`를 복사하고 점검용 Blender 창을 띄운다. 이 창에만 온라인 모드를 적용하고 파일 자동 실행을 끈다. `start_probe.py`가 공식 애드온을 임시로 활성화한다. MCP 클라이언트는 프로젝트 가상환경의 `python -I -m blmcp`와 표준 입출력으로 통신하고, 서버와 애드온은 `127.0.0.1`의 임시 포트로 통신한다. 전역 설정과 기존 브리찌 창은 그대로 둔다.

결과는 실행별로 `outputs/blender-lab/`에 보관한다. 이 점검은 저장 전 편집 내용을 읽지 않으며 파일 위치를 옮기므로 일부 상대 경로 자산의 해석이 달라질 수 있다. 정상 종료 시 임시 복사본을 지우고 점검 창과 연결을 닫는다. 점검 창에서 사용자가 편집하거나 다른 파일을 열면 해당 창은 유지한다. 최초 점검 중 Blender가 시스템 임시 폴더의 `quit.blend`에 세션을 기록했다. 이후에는 복구 파일도 점검별 임시 폴더에 분리했다.

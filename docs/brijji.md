# 브리찌 사용법

**브리찌**는 Codex에서 이 프로젝트의 Blender 창을 제어하는 도구다. Codex 등록명은 `brijji`다. “브리찌로 지금 화면 보여줘”, “브리찌로 캐릭터 색을 수정하고 미리보기 보여줘”처럼 요청한다.

## 연결 방식

Codex가 표준 입출력으로 `bridge/mcp_server.py`를 실행한다. 서버는 [공식 Blender Lab MCP v1.0.3](https://projects.blender.org/lab/blender_mcp/releases/tag/v1.0.3)의 기능 13개와 브리찌 기능 6개를 제공한다. 공식 도구 중 문서 조회 3개는 그대로 등록한다. 다른 10개는 브리찌가 요청 이름과 인자를 파일 큐로 전달하면 Blender 메인 스레드에서 공식 조회 코드를 실행한다. 캡처는 요청 시점의 PNG다.

기존 CLI와 같은 세션·잠금·작업 폴더를 사용한다. Blender 전역 애드온과 상시 TCP 서버가 필요 없다. 공식 배포본의 직접 Python 실행, 별도 파일을 여는 명령, 화면 이동 및 렌더 도구는 이 서버에 노출하지 않는다. 승인된 변경은 `run_workflow`가 기존 브리찌의 백업 → 실행 → 원본 및 사본 저장 → 미리보기 절차로 처리한다. 실행하는 Python은 사용자 계정 권한을 가지므로 신뢰하는 스크립트만 사용한다.

## 작업 순서

1. `bridge_status`의 `root`와 `session`, `pid`를 확인한다. 이 PC에서 등록한 경로가 다른 프로젝트 작업 중에도 사용되므로 주의한다. 연결이 없으면 `start_blender`를 호출한다. 이미 연결되어 있으면 같은 창을 재사용한다. 도구 목록만 조회할 때는 Blender 창을 열지 않는다.
2. `get_scene`으로 파일, 활성 카메라, 객체, 저장 전 변경 여부를 확인한다. `get_objects_summary`, `get_object_detail_summary`, `get_screenshot_of_area_as_image` 등으로 상태를 확인한다. 필요하면 `get_python_api_docs`, `search_api_docs`, `search_manual_docs`를 쓴다. 이 문서는 공식 MCP에 포함된 버전이므로 5.3 전용 기능은 실제 설치판과 대조한다.
3. 제작 스크립트를 `workflows/<작업명>/` 아래에 작성하고 `run_workflow`의 `script`에 프로젝트 상대 경로, `label`에 작업 요약을 전달한다. 기본 실행은 `scenes/current.blend`에 저장하므로 다른 파일을 열었거나 수동 수정이 있으면 먼저 확인한다. `no_preview=true`는 빠른 연속 수정에서만 쓴다.
4. 카메라 미리보기는 `preview`를 사용한다. `max_side`는 기본 960픽셀, 0은 원래 크기다. 기존 해상도보다 확대하지 않는다. 작업 결과의 PNG 경로는 `root` 기준이다. `outputs/latest.json`은 마지막 카메라 미리보기를 가리킨다. 화면 캡처는 이를 변경하지 않는다.
5. MCP가 40초 안에 작업 완료를 확인하지 못하면 `pending`과 작업 ID가 반환될 수 있다. `get_job_result(job_id)`, `bridge_status`, `outputs/jobs/<id>/result.json`으로 확인한다. 연결이 끊기거나 시간 초과가 나도 작업을 다시 제출하지 않는다. 시작·중지, 백업 복구, 오류 처리 세부 절차는 [기존 CLI 문서](../README.md)를 따른다.

## 현재 대화에서 MCP 도구가 표시되지 않을 때

프로젝트 루트에서 같은 서버를 직접 호출할 수 있다. PowerShell에서 아래와 같이 실행한다.

```powershell
$python = '.runtime/blender-lab/mcp/.venv/Scripts/python.exe'
& $python -I -X utf8 scripts/brijji.py list
& $python -I -X utf8 scripts/brijji.py bridge_status
& $python -I -X utf8 scripts/brijji.py get_scene
& $python -I -X utf8 scripts/brijji.py get_screenshot_of_area_as_image
```

마지막 인수로 JSON 객체를 전달해 도구 인자를 지정할 수 있다. 화면 캡처 응답은 `outputs/brijji/`에 복사한다. MCP 환경이 없는 PC에서는 기존 `scripts/blender.ps1` 명령을 사용할 수 있다.

## 다른 Windows PC에서 등록

이 PC는 이미 등록되어 있다. 새 PC에서는 먼저 [공식판 준비 절차](../workflows/blender-lab/README.md#재현)로 태그 `v1.0.3`과 전용 가상환경을 준비한다. 전역 `blender-mcp` 명령은 이름이 같은 커뮤니티판일 수 있다. 다음 명령은 이 저장소 루트에서 실행한다. 같은 이름의 기존 등록이 있을 때는 경로를 먼저 비교한다.

```powershell
$python = (Resolve-Path -LiteralPath '.runtime/blender-lab/mcp/.venv/Scripts/python.exe').Path
$server = (Resolve-Path -LiteralPath 'bridge/mcp_server.py').Path
codex mcp add brijji -- $python -I -X utf8 $server
codex mcp get brijji --json
```

등록은 PC별 설정이다. 이 저장소의 위치를 옮기면 실행 경로를 갱신한다. 이전 버전 브리찌가 연결되어 `lab_queries`가 없으면 수동 작업을 먼저 보존하고 기존 CLI에서 `stop` 후 `start`한다. 기존 창은 남고 새 창에 연결된다.

## 검증 범위

2026-12-12 Windows Blender 5.3.1에서 Codex에 등록한 명령으로 17개 도구를 호출했다. 프로젝트 원본에서 장면과 카메라, 전체 창 및 3D 화면, 파일 상태, 외부 참조와 문서 검색을 확인했다. 원본과 `outputs/latest.json`의 SHA-256은 유지됐다. [검증 기록](current-state.md)의 로컬 출력 폴더에 화면과 결과를 남겼다.

나머지 `run_workflow`와 `preview`는 독립된 테스트 프로젝트에서 실제 Blender로 검사했다. 기본 큐브 이동, 변경 전후 사본과 스크립트 보존, 잘못된 경로 거부, 160×90 → 96×54 → 160×90 복원을 확인했다. `BLENDER_E2E=1`로 기존 테스트를 포함해 61개가 통과했다. 다른 운영체제와 GPU는 검증하지 않았다.

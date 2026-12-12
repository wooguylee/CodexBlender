"""브리찌 stdio MCP. 공식 Blender Lab 조회와 기존 프로젝트 제작 경로를 한 창에 연결한다."""
import asyncio
from importlib.metadata import version
from pathlib import Path
import re
import sys
from types import SimpleNamespace

from blmcp import tools as lab_tools
from blmcp.tools import get_python_api_docs, search_api_docs, search_manual_docs
from blmcp.tools.get_screenshot_of_area_as_image_toolcode import AreaUIType
from mcp.server.fastmcp import FastMCP, Image
from mcp.types import ToolAnnotations

sys.path.insert(0, str(Path(__file__).resolve().parent))
import blender_lab
import client
from common import project_path, read_json

ROOT = client.ROOT
if (version('blender-mcp') != blender_lab.VERSION or
        Path(lab_tools.__file__).resolve().parent != (blender_lab.lab_package(ROOT) / 'tools').resolve()):
    raise RuntimeError('Use the project Blender Lab environment. See docs/brijji.md')

server = FastMCP('brijji', instructions=(
    '브리찌는 이 프로젝트의 Blender와 Blender Lab MCP를 연결합니다. '
    'bridge_status로 연결과 경로를 확인하고 연결이 없으면 start_blender를 사용하세요. '
    '편집 전 get_scene으로 대상과 카메라를 확인하세요. 변경은 run_workflow로만 요청하세요. '
    'pending이면 같은 작업을 다시 보내지 말고 get_job_result로 확인하세요.'
), log_level='WARNING')
READ = ToolAnnotations(readOnlyHint=True)
WRITE = ToolAnnotations(readOnlyHint=False, destructiveHint=True, idempotentHint=False)

# These three official tools use the bundled manual and API, even without Blender.
for module in (get_python_api_docs, search_api_docs, search_manual_docs):
    module.register(server)


def send(command, **options):
    return client.send(SimpleNamespace(command=command, timeout=40, **options))


@server.tool(annotations=READ)
def bridge_status() -> dict[str, object]:
    """브리찌의 프로젝트 경로, Blender 버전·연결·작업 상태와 Blender Lab 버전을 조회합니다."""
    return {**client.status(), 'root': str(ROOT), 'blender_lab': blender_lab.VERSION}


@server.tool(annotations=ToolAnnotations(readOnlyHint=False, destructiveHint=False, idempotentHint=True))
async def start_blender() -> dict[str, object]:
    """프로젝트 전용 Blender 창을 재사용하거나 scenes/current.blend로 엽니다."""
    return await asyncio.to_thread(client.start, SimpleNamespace(file=None, background=False, timeout=40))


@server.tool(annotations=READ)
def get_scene() -> dict[str, object]:
    """현재 장면 파일과 카메라, 객체 이름·종류·위치·크기 및 저장 전 변경 여부를 조회합니다."""
    return send('scene')


@server.tool(annotations=READ)
def get_job_result(job_id: str) -> dict[str, object]:
    """이미 제출한 작업의 결과를 확인합니다. pending일 때도 작업을 다시 제출하지 않습니다."""
    if not re.fullmatch(r'[0-9]{8}T[0-9]{6}-[a-f0-9]{10}', job_id):
        raise ValueError('Invalid job ID')
    folder = project_path(ROOT, f'outputs/jobs/{job_id}')
    request = read_json(folder / 'request.json')
    session = project_path(ROOT, '.runtime/sessions/' + request['session'])
    if any((session / state / (job_id + '.json')).exists() for state in ('queue', 'working')):
        return {'ok': False, 'pending': True, 'id': job_id, 'session': request['session']}
    return read_json(folder / 'result.json')


@server.tool(annotations=WRITE)
async def run_workflow(script: str, label: str, no_preview: bool = False) -> dict[str, object]:
    """승인된 workflows/ 아래 Python 파일을 실행합니다. 실행 전 백업과 실행 후 원본·사본·기본 PNG를 저장합니다.

    script는 프로젝트 상대 경로입니다. 저장 전 수동 변경도 포함될 수 있습니다.
    결과 파일 경로는 bridge_status의 root 기준입니다. 오류가 나면 부분 변경이 남을 수 있습니다.
    """
    path = project_path(ROOT, script)
    if not path.is_relative_to(ROOT / 'workflows') or path.suffix.lower() != '.py' or not path.is_file():
        raise ValueError('Expected an existing workflows/*.py file')
    if not label.strip():
        raise ValueError('A workflow label is required')
    return await asyncio.to_thread(send, 'run', script=path.relative_to(ROOT).as_posix(),
                                   label=label, no_preview=no_preview)


@server.tool(annotations=ToolAnnotations(readOnlyHint=False, destructiveHint=False))
async def preview(max_side: int = 960) -> dict[str, object]:
    """현재 카메라로 PNG를 저장하고 경로를 반환합니다. 긴 변 64~8192px, 0은 원래 설정입니다."""
    return await asyncio.to_thread(send, 'preview', max_side=max_side)


def query(tool, **arguments):
    result = send('lab', tool=tool, arguments=arguments, label=tool)
    if not result['ok']:
        raise RuntimeError(f"{result.get('id')}: {result.get('error')}")
    return result['data']


def add_summary(tool, description):
    def summary() -> dict[str, object]:
        return query(tool)
    server.add_tool(summary, name=tool, description=description, annotations=READ)


for tool, description in blender_lab.SUMMARIES.items():
    add_summary(tool, description)


@server.tool(annotations=READ)
def get_object_detail_summary(name: str) -> dict[str, object]:
    """이름으로 Blender 객체의 변환, 부모, 제약, 재질과 모디파이어를 조회합니다."""
    return query('get_object_detail_summary', name=name)


def screenshot(tool, **args):
    path = query(tool, **args)['screenshot']
    return Image(path=str(project_path(ROOT, path)))


@server.tool(annotations=READ)
def get_screenshot_of_area_as_image(area_ui_type: AreaUIType = 'VIEW_3D') -> Image:
    """브리찌 창의 지정 영역을 PNG로 캡처합니다. 기본은 3D 뷰입니다."""
    return screenshot('get_screenshot_of_area_as_image', area_ui_type=area_ui_type)


@server.tool(annotations=READ)
def get_screenshot_of_window_as_image() -> Image:
    """브리찌가 연결된 Blender 창 전체를 PNG로 캡처합니다."""
    return screenshot('get_screenshot_of_window_as_image')


if __name__ == '__main__':
    server.run(transport='stdio')

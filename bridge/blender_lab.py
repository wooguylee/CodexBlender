"""브리찌에서 Blender Lab v1.0.3 조회 도구만 실행한다. 별도 TCP 서버는 없다."""
import base64
from pathlib import Path
import runpy
import tomllib

VERSION = '1.0.3'
SUMMARIES = {
    'get_objects_summary': '현재 장면의 컬렉션과 객체, 선택 및 표시 상태를 확인합니다.',
    'get_screenshot_of_window_as_json': '활성 창의 작업 공간, 화면 영역과 선택 상태를 확인합니다.',
    'get_blendfile_summary_datablocks': '파일의 데이터 블록 수와 렌더 엔진을 확인합니다.',
    'get_blendfile_summary_path_info': '파일 위치와 저장 여부, 저장하지 않은 변경, 백업을 확인합니다.',
    'get_blendfile_summary_missing_files': '경로가 끊긴 외부 자산을 조사합니다.',
    'get_blendfile_summary_of_linked_libraries': '직접 또는 간접으로 연결된 외부 라이브러리를 조회합니다.',
    'get_blendfile_summary_usage_guess': '파일의 주요 용도를 추정합니다.',
}
IMAGES = {'get_screenshot_of_area_as_image', 'get_screenshot_of_window_as_image'}
TOOLS = set(SUMMARIES) | IMAGES | {'get_object_detail_summary'}


def lab_package(root):
    source = Path(root) / '.runtime/blender-lab/mcp'
    manifest = source / 'pyproject.toml'
    if not manifest.is_file() or tomllib.loads(manifest.read_text('utf-8'))['project']['version'] != VERSION:
        raise RuntimeError(f'Blender Lab {VERSION} required. See docs/brijji.md')
    return source / 'blmcp'


def inspect(root, folder, tool, arguments):
    """Only local, fixed upstream templates run. Request values stay data."""
    if tool not in TOOLS or not isinstance(arguments, dict):
        raise ValueError('Invalid Blender Lab query')
    package = lab_package(root)
    # Load the official include expander without importing the MCP SDK into Blender.
    helpers = runpy.run_path(str(package / 'tools_helpers/__init__.py'))
    module = package / 'tools' / (tool + '.py')
    code = helpers['toolcode_load_from_filepath'](str(module))
    namespace = {}
    exec(compile(code, str(module.with_name(tool + '_toolcode.py')), 'exec'), namespace)
    if tool in SUMMARIES and arguments:
        raise ValueError('Unexpected query arguments')
    params = None if tool in SUMMARIES else namespace['Params'](**arguments)
    data = namespace['main'](params)._asdict()
    if data['status'] != 'ok':
        raise RuntimeError(data.get('message') or tool)
    if tool in IMAGES:
        image = base64.b64decode(data.pop('image_base64'), validate=True)
        if not image.startswith(b'\x89PNG\r\n\x1a\n'):
            raise ValueError('Expected a PNG screenshot')
        path = folder / 'screenshot.png'
        path.write_bytes(image)
        data['screenshot'] = path.relative_to(root).as_posix()
    return data

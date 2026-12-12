"""Blender Lab 도구의 범위와 격리된 브리찌 MCP 편집·저장·렌더 검사."""
import asyncio
import json
import os
from pathlib import Path
import shutil
import struct
import subprocess
import sys
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'bridge'))
import blender_lab


class BrijjiTests(unittest.TestCase):
    def test_only_known_queries_can_load_toolcode(self):
        for tool in ('../foo', 'execute_blender_code', 'render_thumbnail_to_path', 'run'):
            with self.subTest(tool=tool), self.assertRaises(ValueError):
                blender_lab.inspect(ROOT, ROOT, tool, {})

    def test_optional_lab_requires_matching_version(self):
        with tempfile.TemporaryDirectory() as tmp:
            package = Path(tmp) / '.runtime/blender-lab/mcp'
            package.mkdir(parents=True)
            with self.assertRaises(RuntimeError):
                blender_lab.lab_package(tmp)
            (package / 'pyproject.toml').write_text('[project]\nversion = "2.0.0"', encoding='utf-8')
            with self.assertRaises(RuntimeError):
                blender_lab.lab_package(tmp)

    @unittest.skipUnless(os.environ.get('BLENDER_E2E') == '1', 'set BLENDER_E2E=1 for real Blender')
    def test_mcp_edits_only_in_isolated_project(self):
        lab = ROOT / '.runtime/blender-lab'
        python = lab / 'mcp/.venv' / ('Scripts/python.exe' if os.name == 'nt' else 'bin/python')
        if not python.is_file():
            self.skipTest('Optional Blender Lab environment missing')
        with tempfile.TemporaryDirectory(dir=ROOT / '.runtime', prefix='브리찌 MCP ') as tmp:
            clone = Path(tmp)
            shutil.copytree(ROOT / 'bridge', clone / 'bridge', ignore=shutil.ignore_patterns('__pycache__'))
            (clone / 'workflows').mkdir()
            (clone / '.runtime').mkdir()
            (clone / '.runtime/blender-lab').symlink_to(lab.resolve(), target_is_directory=True)
            if (ROOT / 'blender.local.json').is_file():
                shutil.copyfile(ROOT / 'blender.local.json', clone / 'blender.local.json')
            env = dict(os.environ, TEMP=tmp, TMP=tmp, TMPDIR=tmp, BLENDER_USER_RESOURCES=tmp)
            subprocess.run([str(python), '-I', '-X', 'utf8', __file__, '--probe', tmp],
                           env=env, check=True, timeout=150)


async def probe(root):
    from mcp import ClientSession, StdioServerParameters
    from mcp.client.stdio import stdio_client

    def cli(command, *args):
        proc = subprocess.run([sys.executable, str(root / 'bridge/client.py'), command, *args],
                              capture_output=True, text=True, encoding='utf-8', timeout=60, check=True)
        return json.loads(proc.stdout)

    def size(result):
        with (root / result['preview']).open('rb') as png:
            return struct.unpack('>II', png.read(24)[16:])

    params = StdioServerParameters(command=sys.executable,
                                   args=['-I', '-X', 'utf8', str(root / 'bridge/mcp_server.py')])
    async with stdio_client(params) as streams, ClientSession(*streams) as session:
        async def call(tool, **args):
            reply = await session.call_tool(tool, args)
            assert not reply.isError, reply.content
            return reply.structuredContent

        await session.initialize()
        names = {t.name for t in (await session.list_tools()).tools}
        assert blender_lab.TOOLS <= names
        assert not any(n.startswith('execute_') or n.endswith('_for_cli') for n in names)
        assert not (await call('bridge_status'))['connected']
        started = cli('start', '--background')
        try:
            assert (await call('start_blender'))['session'] == started['session']
            assert (await call('get_scene'))['scene']['camera']
            for bad in ('bridge/client.py', '../outside.py', 'workflows/missing.py'):
                rejected = await session.call_tool('run_workflow', {'script': bad, 'label': '거절 확인'})
                assert rejected.isError
            script = root / 'workflows/이동.py'
            script.write_text("""# 격리된 테스트 작업에서만 기본 큐브를 이동한다.
s = bpy.context.scene
s.objects['Cube'].location.x = 3.5
s.render.engine = 'CYCLES'
s.cycles.samples = 1
s.render.resolution_x, s.render.resolution_y = 320, 180
s.render.resolution_percentage = 50
""", encoding='utf-8')
            result = await call('run_workflow', script='workflows/이동.py', label='격리된 큐브 이동')
            assert result['ok'] and size(result) == (160, 90), result
            for key in ('backup', 'snapshot', 'file', 'preview'):
                assert (root / result[key]).is_file()
            assert (root / result['backup']).with_name('script.py').read_bytes() == script.read_bytes()
            assert await call('get_job_result', job_id=result['id']) == result
            assert (await call('get_object_detail_summary', name='Cube'))['location'][0] == 3.5
            assert size(await call('preview', max_side=96)) == (96, 54)
            assert size(await call('preview', max_side=0)) == (160, 90)
            assert not (await call('get_scene'))['scene']['dirty']
        finally:
            cli('stop')
        assert not (await call('bridge_status'))['connected']


if __name__ == '__main__':
    if sys.argv[1:2] == ['--probe']:
        asyncio.run(probe(Path(sys.argv[2])))
    else:
        unittest.main()

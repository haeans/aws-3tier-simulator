// Claude Code 훅: js/ 파일을 고친 뒤 npm run lint, 실패하면 결과를 Claude에게 돌려준다
const { execSync } = require('child_process');

let input = '';
process.stdin.on('data', d => { input += d; });
process.stdin.on('end', () => {
  let file;
  try {
    const p = JSON.parse(input);
    file = (p.tool_input && p.tool_input.file_path) || (p.tool_response && p.tool_response.filePath) || '';
  } catch { return; }
  if (!/[\\/]js[\\/].+\.js$/.test(file)) return;
  try {
    execSync('npm run lint', { cwd: process.env.CLAUDE_PROJECT_DIR || process.cwd(), stdio: 'pipe' });
  } catch (e) {
    process.stderr.write(`npm run lint 실패:\n${e.stdout || ''}${e.stderr || ''}`.slice(-4000));
    process.exit(2);
  }
});

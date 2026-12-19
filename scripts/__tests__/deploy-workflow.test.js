import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, '../..');

describe('deploy workflow PR feedback', () => {
  it('posts an updatable PR comment with a build artifact link', async () => {
    const workflow = await readFile(path.join(projectRoot, '.github/workflows/deploy.yml'), 'utf8');

    expect(workflow).toContain("if: github.event_name == 'pull_request'");
    expect(workflow).toContain('actions/upload-artifact@v7');
    expect(workflow).toContain('path: ./dist');
    expect(workflow).toContain('GITHUB_RUN_ID');
    expect(workflow).toContain('/actions/runs/');
    expect(workflow).toContain('<!-- pr-preview-artifact-link -->');
    expect(workflow).toContain('github.rest.issues.listComments');
    expect(workflow).toContain('github.rest.issues.updateComment');
    expect(workflow).toContain('github.rest.issues.createComment');
  });

  it('does not let fork PR preview comments fail otherwise successful builds', async () => {
    const workflow = await readFile(path.join(projectRoot, '.github/workflows/deploy.yml'), 'utf8');

    expect(workflow).toContain(
      'github.event.pull_request.head.repo.full_name == github.repository'
    );
  });

  it('enforces lint, unit/contract tests, and AI entrypoint verification before building', async () => {
    const workflow = await readFile(path.join(projectRoot, '.github/workflows/deploy.yml'), 'utf8');

    expect(workflow).toContain('run: npm run lint');
    expect(workflow).toContain('run: npm test');
    expect(workflow).toContain('run: npm run ai:verify');
    expect(workflow).toContain('run: npm run build');
  });

  it('forbids injecting secret-bearing VITE_* variables into the static build', async () => {
    const workflow = await readFile(path.join(projectRoot, '.github/workflows/deploy.yml'), 'utf8');

    expect(workflow).not.toContain('VITE_GEMINI_API_KEY');
    expect(workflow).not.toContain('secrets.GEMINI_API_KEY');
    expect(workflow).not.toMatch(/^\s*VITE_[A-Z0-9_]+\s*:.*\$\{\{\s*secrets\./im);
    expect(workflow).not.toMatch(
      /^\s*VITE_[A-Z0-9_]*(?:KEY|SECRET|TOKEN|PASSWORD|CREDENTIAL|PRIVATE)[A-Z0-9_]*\s*:/im
    );
  });
});

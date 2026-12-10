import { describe, expect, it } from 'vitest';
import { createGithubDouble, type GithubRepoFixture, type IssueComment } from './github-double';

describe('the GitHub double', () => {
  it('links a known issue with its status (K-6)', async () => {
    const github = createGithubDouble();
    const result = await github.getIssue('birdseed/app', 212);
    expect(result).toMatchObject({
      ok: true,
      issue: { title: 'Dark mode, please', state: 'open' },
    });
  });

  it('refuses an unknown issue number with the K-6 copy', async () => {
    const github = createGithubDouble();
    await expect(github.getIssue('birdseed/app', 999)).resolves.toEqual({
      ok: false,
      reason: 'No issue has that number. Check it in GitHub, like #212.',
    });
  });

  it('refuses a repo that is not linked (W-56 scope)', async () => {
    const github = createGithubDouble();
    await expect(github.getIssue('other/repo', 212)).resolves.toMatchObject({ ok: false });
    await expect(github.commentOnIssue('other/repo', 212, 'hi')).resolves.toMatchObject({
      ok: false,
    });
    await expect(github.getPullRequest('other/repo', 219)).resolves.toBeNull();
  });

  it('comments on issues and records them', async () => {
    const github = createGithubDouble();
    const result = await github.commentOnIssue(
      'birdseed/app',
      212,
      'Fixed in 2.3, rolling out now.',
    );
    expect(result).toMatchObject({ ok: true, commentId: 'comment_1' });
    expect(github.comments satisfies readonly IssueComment[]).toHaveLength(1);
    expect(github.comments[0]).toMatchObject({
      repo: 'birdseed/app',
      issueNumber: 212,
      body: 'Fixed in 2.3, rolling out now.',
    });
  });

  it('accepts a custom repo fixture for a repo without issues', async () => {
    const repo: GithubRepoFixture = { repo: 'birdseed/app', issues: [], pullRequests: [] };
    const github = createGithubDouble({ repos: [repo] });
    await expect(github.getIssue('birdseed/app', 212)).resolves.toMatchObject({ ok: false });
  });

  it('reads pull requests in the linked repo', async () => {
    const github = createGithubDouble();
    await expect(github.getPullRequest('birdseed/app', 219)).resolves.toMatchObject({
      title: 'Add the dark theme toggle',
    });
  });

  it('finds the pull request tied to a linked issue (W-56b, D-2)', async () => {
    const github = createGithubDouble();
    await expect(github.findPullRequestForIssue('birdseed/app', 212)).resolves.toMatchObject({
      number: 219,
      state: 'open',
    });
    await expect(github.findPullRequestForIssue('birdseed/app', 999)).resolves.toBeNull();
    await expect(github.findPullRequestForIssue('other/repo', 212)).resolves.toBeNull();
  });

  it('arms the failure switches for checkers', async () => {
    const github = createGithubDouble();
    github.switches.failWith('refused');
    await expect(github.getIssue('birdseed/app', 212)).rejects.toMatchObject({
      fault: { kind: 'refused' },
    });
    github.switches.revoke();
    await expect(github.getPullRequest('birdseed/app', 219)).rejects.toMatchObject({
      fault: { kind: 'revoked' },
    });
    github.switches.reset();
    await expect(github.getIssue('birdseed/app', 212)).resolves.toMatchObject({ ok: true });
  });
});

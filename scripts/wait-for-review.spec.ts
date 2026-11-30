import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/**
 * `wait_for_review` from scripts/agent-poller.sh, run for real in bash with `gh` and `ci_state`
 * replaced by shell functions. One case per line of the AGENTS.md list for a gate: missing, empty,
 * unreadable, about another commit, changed between two reads.
 */
const poller = readFileSync(new URL('./agent-poller.sh', import.meta.url), 'utf8');

/** The source of one function: from `name() {` to the first line that is only `}`. */
function fn(name: string): string {
	const match = poller.match(new RegExp(`^${name}\\(\\) \\{\\n[\\s\\S]*?^\\}$`, 'm'));
	if (!match) throw new Error(`no function ${name} in agent-poller.sh`);
	return match[0];
}

interface World {
	/** Body of the fake `head_sha`. */
	head?: string;
	/** Body of the fake `ci_state`. */
	ci?: string;
	/** Body of the fake `gh`, which answers the review count. */
	gh?: string;
}

function wait({ head = 'echo abc1234', ci = 'echo passed', gh = 'echo 1' }: World) {
	const script = [
		'set -euo pipefail',
		'REPO=o/r pr=7 WAIT_MINUTES=0 WAIT_DETAIL=',
		`head_sha() { ${head}; }`,
		`ci_state() { ${ci}; }`,
		`gh() { ${gh}; }`,
		fn('qodo_reviews_of'),
		fn('wait_for_review'),
		'if wait_for_review; then echo PASSED; else echo "NOT: $WAIT_DETAIL"; fi'
	].join('\n');
	const run = spawnSync('bash', ['-c', script], { encoding: 'utf8' });
	expect(run.status, run.stderr).toBe(0);
	return run.stdout.trim();
}

describe('wait_for_review', () => {
	it.each(['passed', 'failed'])('passes with CI %s and a review of the head', (state) => {
		expect(wait({ ci: `echo ${state}` })).toBe('PASSED');
	});

	it('does not pass when the head cannot be read (issue 36)', () => {
		expect(wait({ head: 'return 1' })).toBe('NOT: could not read the head of PR #7');
	});

	it.each([
		['prints nothing', 'true'],
		['fails', 'return 1']
	])('does not pass when `gh` %s for the head, through the real head_sha', (_how, gh) => {
		const script = [
			'set -euo pipefail',
			'REPO=o/r pr=7 WAIT_MINUTES=0 WAIT_DETAIL=',
			`gh() { ${gh}; }`,
			'ci_state() { echo passed; }',
			fn('head_sha'),
			fn('qodo_reviews_of'),
			fn('wait_for_review'),
			'if wait_for_review; then echo PASSED; else echo "NOT: $WAIT_DETAIL"; fi'
		].join('\n');
		const run = spawnSync('bash', ['-c', script], { encoding: 'utf8' });
		expect(run.stdout.trim(), run.stderr).toBe('NOT: could not read the head of PR #7');
	});

	it.each(['none', 'pending', 'something-new', ''])('does not pass with CI "%s"', (state) => {
		expect(wait({ ci: `echo '${state}'` })).toMatch(/^NOT: CI is/);
	});

	it('does not pass when the CI state cannot be read', () => {
		expect(wait({ ci: 'return 1' })).toBe('NOT: CI is unreadable; Qodo reviews of abc1234: 1');
	});

	it('does not pass with no review of the head', () => {
		expect(wait({ gh: 'echo 0' })).toMatch(/^NOT: .*reviews of abc1234: 0/);
	});

	it('does not pass when the reviews cannot be read', () => {
		expect(wait({ gh: 'return 1' })).toBe('NOT: CI is passed; Qodo reviews of abc1234: unreadable');
	});

	it('does not pass when the head moves during the wait', () => {
		// The first read answers one commit, every later one another.
		const head = 'if [ -e "$flag" ]; then echo def5678; else touch "$flag"; echo abc1234; fi';
		expect(wait({ head: `flag="\${TMPDIR:-/tmp}/wait-$$"; ${head}` })).toBe(
			'NOT: the head moved from abc1234 to def5678 during the wait'
		);
	});

	it('refuses to count reviews of an empty SHA', () => {
		const script = `gh() { echo 1; }\n${fn('qodo_reviews_of')}\nqodo_reviews_of ""`;
		const run = spawnSync('bash', ['-c', script], { encoding: 'utf8' });
		expect(run.status).toBe(1);
		expect(run.stdout).toBe('');
	});
});

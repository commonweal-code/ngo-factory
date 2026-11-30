import { describe, expect, it } from 'vitest';
import { projectLink, smokeCheck, textOf } from './smoke-check.mjs';

const BASE = 'https://example.test/ngo-factory/';
const list = `<p>Nonproduction demo</p><span>Submitting is off in this demo</span><a href="./projects/seed-bank-inventory">Seed bank inventory</a>
<p>Delivered. Estimate versus actual is on its page <!--x-->(simulated).</p>`;
const project = `<p>Nonproduction demo</p><span>Submitting is off in this demo</span><h2>Estimate versus actual <small>(simulated)</small></h2>
<table><tr><td>Tokens</td><td>3,000,000 to 6,000,000</td><td>7,200,000</td><td>Over the estimate</td></tr></table>`;

/** A fake demo: the list at the base address, the project page one link away. */
function site(pages: { list?: string; project?: string; status?: number }) {
	return (async (url: string) => {
		const body = url === BASE ? (pages.list ?? list) : (pages.project ?? project);
		return new Response(body, { status: pages.status ?? 200 });
	}) as typeof fetch;
}

describe('textOf', () => {
	it('joins text split by tags and comments, and drops scripts', () => {
		expect(textOf('<p>a <!--x--><b>b</b></p><script>c</script>')).toBe('a b');
	});
});

describe('projectLink', () => {
	it('resolves the relative link under the base path', () => {
		expect(projectLink(list, BASE)).toBe(`${BASE}projects/seed-bank-inventory`);
	});
});

describe('smokeCheck', () => {
	it('passes the expected pages', async () => {
		await expect(smokeCheck(BASE, { fetchFn: site({}) })).resolves.toBeUndefined();
	});

	it.each([
		['an HTTP error', { status: 404 }, /answered 404/],
		['a list without the project link', { list: list.replace(/href="[^"]*"/, '') }, /no link/],
		['a list without the demo label', { list: list.replace('Nonproduction demo', '') }, /list/],
		['a list without "simulated"', { list: list.replace('(simulated)', '') }, /\(simulated\)/],
		[
			'a list without the submit-off notice',
			{ list: list.replace('Submitting is off', '') },
			/off/
		],
		[
			'a page without the comparison table',
			{ project: project.replace(/<table>[\s\S]*/, '') },
			/table/
		],
		['the row outside a table', { project: project.replace(/<\/?table>/g, '') }, /table/],
		['a link to another site', { list: list.replace('./', 'https://elsewhere.test/') }, /no link/],
		['an unmarked comparison', { project: project.replace('(simulated)', '') }, /\(simulated\)/]
	])('fails on %s', async (_name, pages, message) => {
		await expect(smokeCheck(BASE, { fetchFn: site(pages) })).rejects.toThrow(message);
	});

	it('fails on purpose when asked for text the page does not have', async () => {
		await expect(
			smokeCheck(BASE, { fetchFn: site({}), alsoExpect: 'not on this page' })
		).rejects.toThrow('not on this page');
	});

	it('fails when the demo cannot be reached', async () => {
		const down = (async () => {
			throw new TypeError('fetch failed');
		}) as typeof fetch;
		await expect(smokeCheck(BASE, { fetchFn: down })).rejects.toThrow('fetch failed');
	});
});

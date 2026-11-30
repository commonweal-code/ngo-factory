// Synthetic check of the deployed demo: the journey a visitor takes from the project list to the
// delivered project's estimate-versus-actual table. A 200 alone proves nothing, so each page must
// show what the app promises. Run by .github/workflows/monitor.yml, or by hand:
//   node scripts/smoke-check.mjs https://iwerksom.github.io/ngo-factory/
// A second argument is extra text the project page must contain. The monitor uses it to force a
// failure on purpose, to test the alert, without touching the running demo.
import { pathToFileURL } from 'node:url';

const SLUG = 'seed-bank-inventory';
const TIMEOUT_MS = 20_000;
const DEMO_NOTICES = ['Nonproduction demo', 'Submitting is off in this demo'];
const ROW = 'Tokens 3,000,000 to 6,000,000 7,200,000 Over the estimate';

/** Tags and Svelte's hydration comments removed, so a phrase split by markup still matches. */
export function textOf(html) {
	return html
		.replace(/<(script|style)\b[\s\S]*?<\/\1>/g, ' ')
		.replace(/<!--[\s\S]*?-->/g, '')
		.replace(/<[^>]+>/g, ' ')
		.replace(/\s+/g, ' ')
		.trim();
}

/** Every `<table>` on the page, as text. */
export function tablesOf(html) {
	return (html.match(/<table\b[\s\S]*?<\/table>/g) ?? []).map(textOf);
}

/**
 * The address of the delivered project's page, as linked from the list. `null` when not linked, or
 * when the link leaves the demo: another site's page must never pass for ours.
 */
export function projectLink(listHtml, baseUrl) {
	const match = listHtml.match(new RegExp(`href="([^"]*projects/${SLUG})"`));
	if (!match) return null;
	const url = new URL(match[1], baseUrl).href;
	return url.startsWith(new URL('.', baseUrl).href) ? url : null;
}

async function page(fetchFn, url) {
	const response = await fetchFn(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
	if (!response.ok) throw new Error(`${url} answered ${response.status}`);
	return response.text();
}

function expectText(html, phrases, where) {
	const text = textOf(html);
	const missing = phrases.filter((phrase) => !text.includes(phrase));
	if (missing.length > 0) {
		throw new Error(`${where} does not show: ${missing.map((m) => `"${m}"`).join(', ')}`);
	}
}

/** Throws with the first thing that is wrong. Anything unreadable counts as wrong. */
export async function smokeCheck(baseUrl, { fetchFn = fetch, alsoExpect = '' } = {}) {
	const list = await page(fetchFn, baseUrl);
	expectText(
		list,
		[
			...DEMO_NOTICES,
			'Seed bank inventory',
			'Estimate versus actual is on its page',
			'(simulated)'
		],
		'The project list'
	);

	const url = projectLink(list, baseUrl);
	if (!url) throw new Error(`The project list has no link to ${SLUG} inside the demo`);

	const project = await page(fetchFn, url);
	expectText(
		project,
		[...DEMO_NOTICES, 'Estimate versus actual (simulated)', ...(alsoExpect ? [alsoExpect] : [])],
		'The delivered project page'
	);
	if (!tablesOf(project).some((table) => table.includes(ROW))) {
		throw new Error(`The delivered project page has no table with the row "${ROW}"`);
	}
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
	const [baseUrl, alsoExpect] = process.argv.slice(2);
	try {
		if (!baseUrl) throw new Error('Usage: node scripts/smoke-check.mjs <base url> [extra text]');
		await smokeCheck(baseUrl, { alsoExpect });
		console.log(`PASS ${new Date().toISOString()} ${baseUrl}`);
	} catch (error) {
		console.log(`FAIL ${new Date().toISOString()} ${error.message}`);
		process.exitCode = 1;
	}
}

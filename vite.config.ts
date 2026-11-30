import { defineConfig } from 'vitest/config';
import adapter from '@sveltejs/adapter-auto';
import staticAdapter from '@sveltejs/adapter-static';
import { sveltekit } from '@sveltejs/kit/vite';

// STATIC_DEMO=1 builds the read-only, nonproduction copy for GitHub Pages (README, "Demo and
// monitor"). The normal build is not affected. The base path is the repository name, as Pages serves it.
const staticDemo = process.env.STATIC_DEMO === '1';

export default defineConfig({
	define: { __STATIC_DEMO__: JSON.stringify(staticDemo) },
	plugins: [
		sveltekit({
			compilerOptions: {
				// Force runes mode for the project, except for libraries. Can be removed in svelte 6.
				runes: ({ filename }) =>
					filename.split(/[/\\]/).includes('node_modules') ? undefined : true
			},

			// adapter-auto only supports some environments, see https://svelte.dev/docs/kit/adapter-auto for a list.
			// If your environment is not supported, or you settled on a specific environment, switch out the adapter.
			// See https://svelte.dev/docs/kit/adapters for more information about adapters.
			// `strict: false` because the submit page has a form action, so it cannot be prerendered.
			adapter: staticDemo ? staticAdapter({ strict: false }) : adapter(),
			paths: { base: staticDemo ? '/ngo-factory' : '' }
		})
	],
	test: {
		expect: { requireAssertions: true },
		projects: [
			{
				extends: './vite.config.ts',
				test: {
					name: 'server',
					environment: 'node',
					include: ['src/**/*.{test,spec}.{js,ts}', 'scripts/**/*.{test,spec}.{js,ts}'],
					exclude: ['src/**/*.svelte.{test,spec}.{js,ts}']
				}
			}
		]
	}
});

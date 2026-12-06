/// <reference types="vitest/config" />
import { defineConfig } from "vite"
import react from "@vitejs/plugin-react"
import { dataFilesPlugin } from "./data-files.ts"

export default defineConfig({
	plugins: [react(), dataFilesPlugin()],
	server: { port: 3000 },
	// firebase.json serves this folder
	build: {
		outDir: "build",
		rolldownOptions: {
			output: {
				// Libraries in their own chunks: smaller entry chunk, cached across app deploys.
				// A group also takes the dependencies of its modules, so React goes first
				// (an earlier group wins); otherwise react-leaflet would pull React into "leaflet".
				codeSplitting: {
					groups: [
						{ name: "react", test: /[\\/]node_modules[\\/](react|react-dom|scheduler)[\\/]/ },
						{ name: "leaflet", test: /[\\/]node_modules[\\/](@react-leaflet|react-leaflet|leaflet)[\\/]/ },
					],
				},
			},
		},
	},
	test: {
		environment: "jsdom",
		// One jsdom per worker instead of one per test file (each file still gets its own
		// context): about twice as fast.
		pool: "vmThreads",
		globals: true,
		setupFiles: "./src/setupTests.ts",
		css: { modules: { classNameStrategy: "non-scoped" } },
	},
})

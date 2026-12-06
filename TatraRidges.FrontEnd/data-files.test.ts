// @vitest-environment node
import { readFile } from "node:fs/promises"
import {
	dataFile,
	formatDataFile,
	formatManualFile,
	parseManualFile,
	staleFiles,
} from "./data-files"
import { dataVersion } from "./src/data-version"

// The files in git were written by tools/elevation (data_files.py, dump()): the dev server
// must write the same text, or every save would show unrelated rows in the diff.
const text = async (file: URL) =>
	(await readFile(file, "utf-8")).replace(/\r\n/g, "\n")

describe("data files", () => {
	it.each([dataFile.tatraData, dataFile.ridgeGeometry])(
		"are written like the elevation scripts write them (%s)",
		async file => {
			const content = await text(file)
			expect(formatDataFile(JSON.parse(content))).toBe(content)
		}
	)

	it("put the root's members on separate rows and every array element on one row", () => {
		expect(
			formatDataFile({ points: [{ id: 1, lat: 49.2 }], params: { guides: [] }, n: 1 })
		).toBe('{\n\t"points": [\n\t\t{"id":1,"lat":49.2}\n\t],\n\t"params": {\n\t\t"guides": []\n\t},\n\t"n": 1\n}\n')
	})

	it("have a version that ignores line ends and changes with the text", () => {
		const text = '{\n\t"points": [\n\t\t{"id":1,"name":"Świnica"}\n\t]\n}\n'
		expect(dataVersion(text.replace(/\n/g, "\r\n"))).toBe(dataVersion(text))
		expect(dataVersion(text.replace("1", "2"))).not.toBe(dataVersion(text))
	})

	it("refuse a save only for the files that changed on disk since the page loaded them", () => {
		const current = { tatraData: "a", ridgeGeometry: "b" }
		expect(staleFiles({ tatraData: "a", ridgeGeometry: "b" }, current)).toEqual([])
		expect(staleFiles({ ridgeGeometry: "b" }, current)).toEqual([])
		expect(staleFiles({ tatraData: "a", ridgeGeometry: "old" }, current)).toEqual([
			"ridgeGeometry",
		])
	})

	it.each([dataFile.manualPoints, dataFile.manualLines])(
		"keep the format of the manual entries (%s)",
		async file => {
			const content = await text(file)
			expect(formatManualFile(parseManualFile(content))).toBe(content)
		}
	)
})

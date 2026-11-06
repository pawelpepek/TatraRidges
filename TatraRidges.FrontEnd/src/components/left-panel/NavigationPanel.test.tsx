import NavigationPanel from "./NavigationPanel"
import { testClass, testElement } from "../helpers/testHelper"

const testNavigationPanel = (className: string = "") => {
	return <NavigationPanel className={className} />
}

describe("NavigationPanel component", () => {
	test("initialy not renders 'button-logout'", () =>
		testElement(
			{
				component: testNavigationPanel(),
				elementSelector: "#button-logout",
				reducerName: "ui",
			},
			false
		))
	test("render component with className test", () =>
		testClass(
			{
				component: testNavigationPanel("test"),
				elementSelector: "nav",
				reducerName: "ui",
			},
			{ className: "test" }
		))
	describe("in the production build", () => {
		beforeEach(() => {
			vi.stubEnv("DEV", false)
		})
		afterEach(() => {
			vi.unstubAllEnvs()
		})

		test("has no sign-in button", () =>
			testElement(
				{
					component: testNavigationPanel(),
					elementSelector: "#button-login",
					reducerName: "ui",
				},
				false
			))
		test("has no admin tools button", () =>
			testElement(
				{
					component: testNavigationPanel(),
					elementSelector: "#button-admin",
					reducerName: "ui",
				},
				false
			))
	})
	test("initialy renders 'button-login'", () =>
		testElement(
			{
				component: testNavigationPanel(),
				elementSelector: "#button-login",
				reducerName: "ui",
			},
			true
		))
})

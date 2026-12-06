import { useEffect } from "react"
import type { Dispatch } from "@reduxjs/toolkit"
import useAppDispatch from "./use-app-dispatch"

interface UseFetcherProps {
	fetchingMethod: () => (dispatch: Dispatch) => Promise<boolean>
	// The thunk is dispatched again whenever one of these changes.
	dependencies: unknown[]
}

const useFetcher = (props: UseFetcherProps) => {
	const dispatch = useAppDispatch()

	useEffect(() => {
		dispatch(props.fetchingMethod())
	}, [dispatch, ...props.dependencies])
}

export default useFetcher

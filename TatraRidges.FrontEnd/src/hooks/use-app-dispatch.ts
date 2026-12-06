import { useDispatch } from "react-redux"
import type { AppDispatch } from "../store"

// useDispatch that accepts thunks (the data actions of map-actions.ts)
const useAppDispatch = useDispatch.withTypes<AppDispatch>()

export default useAppDispatch

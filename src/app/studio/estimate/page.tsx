import type { Metadata } from "next"
import { ESTIMATE_PATH, ESTIMATE_SEO } from "../../data/site"
import { Estimator } from "../Estimator"

export const metadata: Metadata = {
  ...ESTIMATE_SEO,
  alternates: { canonical: ESTIMATE_PATH },
}

export default function EstimatePage() {
  return <Estimator />
}

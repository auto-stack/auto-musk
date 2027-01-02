// Type-only verification probe for PLAN-273 (`@deepseek-ai/dsh-host-product-telemetry-otel`).
import ProductTelemetry, {
  Config,
  type Config as ProductTelemetryConfig,
  type ProductTelemetryRecord,
  type ProductTelemetryScalar,
} from './rc/packages/host/product-telemetry-otel/src/index.ts'

export type CheckProductTelemetryTypes = [
  ProductTelemetryConfig,
  ProductTelemetryRecord,
  ProductTelemetryScalar,
]
export { Config, ProductTelemetry }

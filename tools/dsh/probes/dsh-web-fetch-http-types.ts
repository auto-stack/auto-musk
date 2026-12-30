import type { Context } from '@deepseek-ai/cordis'
import * as fetchPlugin from '@deepseek-ai/dsh-web-fetch-http'
import type { Config, HttpFetchLimits } from '@deepseek-ai/dsh-web-fetch-http'
import { HttpFetchProvider, LOCAL_FETCH_PROVIDER_ID } from '@deepseek-ai/dsh-web-fetch-http'

export const _name: string = fetchPlugin.name
export const _inject: readonly string[] = fetchPlugin.inject
export const _id: string = LOCAL_FETCH_PROVIDER_ID
export const _ua: string = fetchPlugin.DEFAULT_USER_AGENT
export const _apply = fetchPlugin.apply
export const _provider = HttpFetchProvider
export type _Check = [Config, HttpFetchLimits, Context]

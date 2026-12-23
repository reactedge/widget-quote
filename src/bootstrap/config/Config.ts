import {parseConfig, type SchemaWidgetConfig} from "./ConfigSchema.ts";
import type {WidgetActivity} from "@reactedge/framework/activity";
import {parseRuntimeConfig, type SchemaRuntimeConfig} from "./ConfigSchemaRuntime.ts";

export interface WidgetConfig {
    readonly data: SchemaWidgetConfig["data"];
    readonly settings: SchemaWidgetConfig["settings"];
    readonly runtime: RuntimeConfig
    readonly integrations: ResolvedConfigIntegrations
}

export interface ProductData {
    sku: string
    name: string
    imageUrl: string
    unitPrice: number
    currency: string
    matchPercentage?: number
    matchReason?: string | null
    productType: string;
    configurableOptions: ConfigurableProductOption[];
}

export interface ConfigurableProductOption {
    attributeCode: string;
    label: string;
    values: {
        uid: string;
        label: string;
    }[];
}

export interface RuntimeConfig {
    storeCode: string;
}

export interface ReactEdgeRuntimeConfig {
    readonly integrations: ReactEdgeRuntimeIntegrations;
    readonly context: RuntimeConfig
}

export interface ReactEdgeRuntimeIntegrations {
    readonly magentoGraphql: {
        readonly api: string
    };
    readonly intentApi: {
        readonly baseUrl: string
    };
}

export interface ResolvedConfigIntegrations {
    readonly magentoGraphql: {
        readonly api: string
    };
    readonly intentApi: {
        readonly baseUrl: string
    };
}

export const WIDGET_ID = 'quote';

export function readPreviewConfig(contract: unknown): Readonly<SchemaWidgetConfig> {
    return Object.freeze(parseConfig(contract));
}

export function readWidgetConfig(
    contract: unknown,
    runtime: unknown,
    activity?: WidgetActivity
): WidgetConfig {
    try {
        const parsedContract = parseConfig(contract);
        const parsedRuntime = parseRuntimeConfig(runtime)
        const resolved = resolveConfig(parsedContract, parsedRuntime);

        activity?.log(
            'bootstrap',
            'Config resolved',
            resolved
        );

        return Object.freeze(resolved);

    } catch (e) {
        activity?.log(
            'bootstrap',
            'Invalid widget contract',
            e instanceof Error? e.message: e,
            'error'
        );

        throw e;
    }
}

export function resolveConfig(
    widget: SchemaWidgetConfig,
    runtime: SchemaRuntimeConfig
): WidgetConfig {
    return {
        data: widget.data,
        settings: widget.settings,
        runtime: {
            storeCode: runtime.context.storeCode
        },
        integrations: {
            magentoGraphql: runtime.integrations.magentoGraphql,
            intentApi: runtime.integrations.intentApi
        }
    };
}

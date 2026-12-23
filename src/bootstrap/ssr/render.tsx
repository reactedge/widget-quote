import { renderToString } from 'react-dom/server';
import type { ReactEdgeRuntimeConfig } from "../config/Config.ts";
import { WidgetComponent } from "./WidgetComponent.tsx";

export const renderHtml: (
    config: unknown,
    runtime?: ReactEdgeRuntimeConfig
) => string = (config) => renderToString(<WidgetComponent contract={config} />);

export { buildBootstrap, loadRuntime } from './bootstrap';

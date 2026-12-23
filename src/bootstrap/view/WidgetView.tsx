import type { PreviewProps } from "../../../api/types/ssr.js";
import { readPreviewConfig } from "../config/Config.ts";
import { QuoteTrigger } from "../../components/quote/QuoteTrigger.tsx";

export const WidgetView = ({ contract }: PreviewProps) => {
    const { data } = readPreviewConfig(contract);

    return (
        <section className="quote" aria-label={data.title}>
            <QuoteTrigger title={data.title} />
        </section>
    );
};

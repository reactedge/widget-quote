import { readWidgetConfig } from "../config/Config.ts";
import { QuoteTrigger } from "../../components/quote/QuoteTrigger.tsx";

type Props = {
    contract: unknown;
    runtime: unknown;
};

export const WidgetView = ({ contract, runtime }: Props) => {
    const { data } = readWidgetConfig(contract, runtime);

    return (
        <section className="quote" aria-label={data.title}>
            <QuoteTrigger title={data.title} />
        </section>
    );
};

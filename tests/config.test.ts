import assert from "node:assert/strict";
import { test } from "node:test";
import defaults from "../public/default.json" with { type: "json" };
import { readPreviewConfig, readWidgetConfig } from "../src/bootstrap/config/Config.ts";
import { renderHtml } from "../src/bootstrap/ssr/render.tsx";

const contract = {
    ...defaults,
    data: { title: "Get a custom quote" },
    settings: { colour: "#123456", countryCode: " ca " },
};
const runtime = {
    context: { storeCode: "default" },
    integrations: {
        magentoGraphql: { api: "https://shop.example.test/graphql" },
        intentApi: { baseUrl: "https://intent.example.test" },
    },
};

test("SSR renders the contract title without host services", () => {
    const html = renderHtml(contract);
    assert.match(html, /reactedge-quote/);
    assert.match(html, /data-quote-open/);
    assert.match(html, />Get a custom quote<\/button>/);
    assert.equal(renderHtml(contract, runtime), html);
});

test("both readers apply schema defaults and only browser config exposes runtime values", () => {
    const preview = readPreviewConfig(contract);
    const browser = readWidgetConfig(contract, runtime);
    assert.ok(Object.isFrozen(preview));
    assert.ok(Object.isFrozen(browser));
    assert.deepEqual(preview, {
        ...contract,
        settings: { colour: "#123456", countryCode: "CA", minSearchLength: 2 },
    });
    assert.deepEqual(browser, {
        data: preview.data,
        settings: preview.settings,
        runtime: runtime.context,
        integrations: runtime.integrations,
    });
});

test("both readers validate the full contract", () => {
    const invalid = { ...contract, integration: { requires: ["unknown"] } };
    assert.throws(() => readPreviewConfig(invalid));
    assert.throws(() => readWidgetConfig(invalid, runtime));
});

test("browser config requires valid Magento and Intent endpoints", () => {
    const { magentoGraphql, intentApi } = runtime.integrations;
    for (const integrations of [
        { magentoGraphql }, { intentApi },
        { magentoGraphql, intentApi: { baseUrl: "invalid" } },
        { intentApi, magentoGraphql: { api: "invalid" } },
    ]) {
        assert.throws(() => readWidgetConfig(contract, { ...runtime, integrations }));
    }
});

test("unrelated host integrations do not affect Quote", () => {
    const host = {
        ...runtime,
        integrations: { ...runtime.integrations, googleMaps: { apiKey: "unused" } },
    };
    assert.deepEqual(readWidgetConfig(contract, host).integrations, runtime.integrations);
});

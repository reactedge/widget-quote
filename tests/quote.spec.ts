import {expect, test, type Locator, type Route} from "@playwright/test";
import defaults from "../public/default.json" with {type: "json"};

const contract = {
    ...defaults,
    data: {title: "Get a trail gear quote"},
    settings: {colour: "#234567", minSearchLength: 5, countryCode: "CA"},
};
const shell = {
    sku: "SH23", name: "Trail Shell", __typename: "SimpleProduct",
    price_range: {minimum_price: {final_price: {value: 40, currency: "USD"}}},
};
const boot = {
    sku: "BT42", name: "Trail Boot", __typename: "ConfigurableProduct",
    price_range: {minimum_price: {final_price: {value: 75, currency: "USD"}}},
    configurable_options: [
        {attribute_code: "size", label: "Size", values: [{uid: "size8", label: "8"}, {uid: "size9", label: "9"}]},
        {attribute_code: "width", label: "Width", values: [{uid: "wide", label: "Wide"}, {uid: "regular", label: "Regular"}]},
    ],
};
const categories = {
    attribute_code: "category_id", label: "Category",
    options: [{count: 1, label: "Jackets", value: "11"}, {count: 1, label: "Boots", value: "22"}],
};
const guestCart = "delivery-only";
const methods = [
    {available: true, carrier_code: "post", method_code: "std", method_title: "Standard", amount: {value: 5, currency: "USD"}},
    {available: true, carrier_code: "post", method_code: "exp", method_title: "Express", amount: {value: 12, currency: "USD"}},
    {available: false, carrier_code: "post", method_code: "same", method_title: "Same day", amount: {value: 18, currency: "USD"}},
];

type Operation = {query: string; variables?: {search?: string; filter?: {category_id?: {in: string[]}}}};
let operations: Operation[];
let recommendations: unknown[];
let shipping: typeof methods | null;

async function magento(route: Route) {
    const operation: Operation = route.request().postDataJSON();
    operations.push(operation);
    const {query, variables} = operation;
    const respond = (data: object) => route.fulfill({json: {data}});
    if (query.includes("createGuestCart")) return respond({createGuestCart: {cart: {id: guestCart}}});
    if (query.includes("addProductsToCart")) return respond({addProductsToCart: {user_errors: []}});
    if (query.includes("estimateShippingMethods")) return respond({estimateShippingMethods: shipping});
    const selected = variables?.filter?.category_id?.in;
    const items = [shell, boot].filter((_, index) => !selected || selected.includes(categories.options[index]!.value));
    return respond({products: {items, aggregations: [categories]}});
}

function mutations() {
    return operations.filter(({query}) => /\bmutation\b/.test(query));
}

let quote: Locator;
let open: Locator;
let dialog: Locator;
let search: Locator;
let results: Locator;
let jacket: Locator;
let boots: Locator;
let subtotal: Locator;
let postcode: Locator;
let checkDelivery: Locator;
let delivery: Locator;

test.beforeEach(async ({page}) => {
    operations = [];
    recommendations = [];
    shipping = methods;
    await page.route("**/default.json*", route => route.fulfill({json: contract}));
    await page.route("**/reactedge-runtime.json*", route => route.fulfill({json: {
        integrations: {
            magentoGraphql: {api: "https://shop.example.test/graphql"},
            intentApi: {baseUrl: "https://intent.example.test"},
        },
        context: {storeCode: "default"},
    }}));
    await page.route("**/graphql", magento);
    await page.route("**/v1/intent/interpret", route => {
        const {intent, attributes} = route.request().postDataJSON();
        expect(intent).toEqual({text: expect.any(String), signals: {}});
        const filters = intent.text === "Trail boots" ? [{attribute: "category_id", value: "22"}] : [];
        if (filters.length) expect(attributes).toEqual([{code: "category_id", label: "Category", options: categories.options}]);
        return route.fulfill({json: {filters}});
    });
    await page.route("**/v1/intent/recommend", route => {
        const payload = route.request().postDataJSON();
        recommendations.push(payload);
        const suggestions = payload.products.map(({sku}: {sku: string}) => ({sku, match: 100, reason: "Relevant"}));
        return route.fulfill({json: {suggestions}});
    });

    await page.goto("/?reactedge_debug=eager");
    quote = page.locator("quote-widget").first();
    await expect(quote).toBeVisible();
    open = quote.locator("[data-quote-open]");
    dialog = quote.getByRole("dialog");
    search = dialog.getByRole("searchbox");
    results = dialog.getByRole("list", {name: "Search results"});
    jacket = dialog.locator('[data-quote-line="SH23"]');
    boots = dialog.locator('[data-quote-line="BT42"]');
    subtotal = dialog.locator("[data-quote-subtotal]");
    postcode = dialog.getByLabel("Postcode");
    checkDelivery = dialog.getByRole("button", {name: "Check delivery"});
    delivery = dialog.getByRole("list", {name: "Estimated delivery methods"});
});

async function findProducts() {
    await open.click();
    await search.fill("Trail");
    await expect(results.getByRole("listitem")).toHaveCount(2);
}

async function add(product: typeof shell | typeof boot) {
    await results.getByRole("button", {name: "Add " + product.name + " to quote"}).click();
}

async function selectBootOptions() {
    await boots.getByLabel("Size for Trail Boot").selectOption({label: "9"});
    await boots.getByLabel("Width for Trail Boot").selectOption({label: "Wide"});
}

async function filterBoots() {
    await findProducts();
    await dialog.getByText("Category", {exact: true}).click();
    await dialog.getByRole("checkbox", {name: /Boots/}).check();
    await expect(results.getByRole("listitem")).toHaveCount(1);
    await expect(results).toContainText(boot.name);
}

async function estimate() {
    await findProducts();
    await add(shell);
    await postcode.fill("k1a 0b1");
    await checkDelivery.click();
}

test("Display the quote button using the title defined in the contract.", async () => {
    await expect(open).toBeVisible();
    await expect(open).toHaveText(contract.data.title);
});

test("Allow visitors to open and close the quote builder.", async () => {
    await expect(dialog).toBeHidden();
    await open.click();
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole("heading", {name: "Add this product"})).toHaveCount(0);
    await dialog.getByRole("button", {name: "Close quote"}).click();
    await expect(dialog).toBeHidden();
});

test("Display the quote heading using the title and colour defined in the contract.", async () => {
    await open.click();
    const heading = dialog.getByRole("heading", {name: contract.data.title});
    await expect(heading).toBeVisible();
    await expect(heading).toHaveCSS("color", "rgb(35, 69, 103)");
});

test("Allow visitors to search the Magento product catalogue once the minimum search length defined in the contract is reached.", async ({page}) => {
    await open.click();
    await page.clock.install();
    await search.fill("Trai");
    await expect(dialog.getByText("Type 1 more character to search.")).toBeVisible();
    await page.clock.runFor(1000);
    expect(operations).toHaveLength(0);
    await search.fill("Trail");
    await expect(results).toContainText(shell.name);
    expect(operations.map(item => item.variables)).toEqual([{search: "Trail", filter: {}}]);
    expect(recommendations).toMatchObject([{
        intentText: "Trail", filters: {},
        products: [{sku: shell.sku, title: shell.name}, {sku: boot.sku, title: boot.name}],
    }]);
});

test("Apply product filters inferred from the visitor's search terms when supplied by the Intent Discovery service.", async () => {
    await open.click();
    await search.fill("Trail boots");
    await expect(results.getByRole("listitem")).toHaveCount(1);
    await expect(results).toContainText(boot.name);
    expect(operations.at(-1)?.variables).toEqual({search: "Trail boots", filter: {category_id: {in: ["22"]}}});
    expect(recommendations.at(-1)).toMatchObject({filters: {category_id: ["Boots"]}});
    await dialog.getByText("Category (1)").click();
    await expect(dialog.getByRole("checkbox", {name: /Boots/})).toBeChecked();
});

test("Allow visitors to refine product search results using the available product filters.", async () => {
    await filterBoots();
    await expect(results).not.toContainText(shell.name);
    expect(operations.at(-1)?.variables?.filter).toEqual({category_id: {in: ["22"]}});
});

test("Allow visitors to clear selected product filters.", async () => {
    await filterBoots();
    await dialog.getByRole("button", {name: "Clear filters"}).click();
    await expect(results.getByRole("listitem")).toHaveCount(2);
    await expect(results).toContainText(shell.name);
    await expect(dialog.getByRole("checkbox", {name: /Boots/})).not.toBeChecked();
});

test("Allow visitors to add products from the search results to their quote.", async () => {
    await findProducts();
    await add(shell);
    await expect(jacket).toContainText(shell.name);
    await expect(jacket.locator("output")).toHaveText("1");
    await expect(subtotal).toHaveText("$40.00");
    expect(mutations()).toEqual([]);
});

test("Allow visitors to select the required options for configurable products.", async () => {
    await findProducts();
    await add(boot);
    await selectBootOptions();
    await expect(boots.getByLabel("Size for Trail Boot")).toHaveValue("size9");
    await expect(boots.getByLabel("Width for Trail Boot")).toHaveValue("wide");
    await postcode.fill("K1A 0B1");
    await checkDelivery.click();
    await expect(delivery).toBeVisible();
    expect(mutations()[1]?.variables).toEqual({
        cartId: guestCart, cartItems: [{sku: boot.sku, quantity: 1, selected_options: ["size9", "wide"]}],
    });
});

test("Allow visitors to increase or decrease the quantity of each product in the quote.", async () => {
    await findProducts();
    await add(shell);
    await add(boot);
    for (const [line, other] of [[jacket, boots], [boots, jacket]] as const) {
        await line.getByRole("button", {name: /Increase/}).click();
        await expect(line.locator("output")).toHaveText("2");
        await expect(other.locator("output")).toHaveText("1");
        await line.getByRole("button", {name: /Decrease/}).click();
        await expect(line.locator("output")).toHaveText("1");
    }
});

test("Allow visitors to remove individual products from the quote.", async () => {
    await findProducts();
    await add(shell);
    await add(boot);
    await jacket.getByRole("button", {name: "Remove"}).click();
    await expect(jacket).toHaveCount(0);
    await expect(boots).toContainText(boot.name);
});

test("Update the estimated subtotal whenever the contents of the quote change.", async () => {
    await findProducts();
    await expect(subtotal).toHaveText("$0.00");
    await add(shell);
    await expect(subtotal).toHaveText("$40.00");
    await add(boot);
    await expect(subtotal).toHaveText("$115.00");
    await jacket.getByRole("button", {name: /Increase/}).click();
    await expect(subtotal).toHaveText("$155.00");
    await boots.getByRole("button", {name: "Remove"}).click();
    await expect(subtotal).toHaveText("$80.00");
    await jacket.getByRole("button", {name: /Decrease/}).click();
    await expect(subtotal).toHaveText("$40.00");
});

test("Allow visitors to request delivery estimates using their postcode and the country defined in the contract.", async () => {
    await estimate();
    await expect(delivery).toBeVisible();
    expect(mutations().at(-1)?.variables).toEqual({
        input: {cart_id: guestCart, address: {country_code: contract.settings.countryCode, postcode: "K1A 0B1"}},
    });
});

test("Prevent delivery estimation until the quote contains products and all required product options have been selected.", async () => {
    await findProducts();
    await postcode.fill("K1A 0B1");
    await expect(checkDelivery).toBeDisabled();
    await add(shell);
    await expect(checkDelivery).toBeEnabled();
    await add(boot);
    await expect(checkDelivery).toBeDisabled();
    await expect(dialog.getByText(/Choose every required option/)).toBeVisible();
    await boots.getByLabel("Size for Trail Boot").selectOption("size9");
    await expect(checkDelivery).toBeDisabled();
    await boots.getByLabel("Width for Trail Boot").selectOption("wide");
    await expect(checkDelivery).toBeEnabled();
    expect(mutations()).toEqual([]);
});

test("Display the available delivery methods and their estimated costs separately from the product subtotal.", async () => {
    await estimate();
    const options = delivery.getByRole("listitem");
    await expect(options).toHaveCount(2);
    await expect(options.filter({hasText: "Standard"})).toContainText("$5.00");
    await expect(options.filter({hasText: "Express"})).toContainText("$12.00");
    await expect(delivery).not.toContainText("Same day");
    await expect(subtotal).toHaveText("$40.00");
});

test("Inform visitors when no delivery methods are available for their postcode.", async () => {
    shipping = [];
    await estimate();
    await expect(dialog.getByText("No delivery methods are available for this postcode.")).toBeVisible();
    await expect(delivery).toBeHidden();
});

test("Inform visitors when delivery estimation fails.", async () => {
    shipping = null;
    await estimate();
    await expect(dialog.getByRole("alert")).toContainText("Magento did not return delivery methods");
    await expect(delivery).toBeHidden();
    shipping = methods;
    await checkDelivery.click();
    await expect(delivery).toBeVisible();
    await expect(dialog.getByRole("alert")).toBeHidden();
});

test("Preserve the quote contents when visitors close and reopen the quote builder.", async ({page}) => {
    await findProducts();
    await add(shell);
    await add(boot);
    await selectBootOptions();
    await jacket.getByRole("button", {name: /Increase/}).click();
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await open.click();
    await expect(jacket.locator("output")).toHaveText("2");
    await expect(boots.getByLabel("Size for Trail Boot")).toHaveValue("size9");
    await expect(boots.getByLabel("Width for Trail Boot")).toHaveValue("wide");
    await expect(subtotal).toHaveText("$155.00");
    expect(mutations()).toEqual([]);
});

test("Allow visitors to build and modify a quote without changing their shopping cart.", async () => {
    await findProducts();
    await add(shell);
    await add(boot);
    await selectBootOptions();
    await jacket.getByRole("button", {name: /Increase/}).click();
    await boots.getByRole("button", {name: "Remove"}).click();
    await expect(subtotal).toHaveText("$80.00");
    expect(mutations()).toEqual([]);

    // Delivery uses a new guest cart isolated from the visitor's shopping cart.
    await postcode.fill("K1A 0B1");
    await checkDelivery.click();
    await expect(delivery).toBeVisible();
    await jacket.getByRole("button", {name: "Remove"}).click();
    await expect(subtotal).toHaveText("$0.00");
    expect(mutations()).toMatchObject([
        {query: expect.stringContaining("createGuestCart")},
        {query: expect.stringContaining("addProductsToCart"), variables: {
            cartId: guestCart, cartItems: [{sku: shell.sku, quantity: 2}],
        }},
        {query: expect.stringContaining("estimateShippingMethods"), variables: {input: {cart_id: guestCart}}},
    ]);
});

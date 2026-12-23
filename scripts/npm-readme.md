# @reactedge/quote

Allow visitors to search a Magento product catalogue, configure products, build an itemised quote and estimate delivery costs without modifying their shopping cart.

For a static preview of the quote button, import `WidgetComponent` from
`@reactedge/quote/ssr` and render `<WidgetComponent contract={contract} />`.
The title comes from `contract.data.title`. The preview ignores the optional
legacy `runtime` prop.

For the interactive quote builder, import `Widget` from `@reactedge/quote`.
Browser mounts require the store code, Magento GraphQL endpoint and Intent API base URL.

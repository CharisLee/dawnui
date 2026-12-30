# DawnUI traffic aggregation

This independent hourly Worker serves anonymous, aggregate-only Cloudflare Web Analytics RUM for the DawnUI hostname. The site UI fetches the report; the static site and MCP deployments do not deploy this Worker.

The active `worker.mjs` entry uses schema v3, with only the **all-traffic** scope (including automated activity captured by Web Analytics). Visits are not unique people; browser-blocked beacons are not counted. Sampling can cause source estimates to vary, so estimates are visibly labeled. The collector uses short, hour-aligned windows and independently cross-checks different aggregate query shapes, prioritizing denser observed sampling over larger values. It never applies a sampling multiplier to an already aggregated count. The quality policy is a conservative screening rule, not a statistical confidence interval. Extreme sampling, unsupported or inconsistent dimensions, and missing time windows are not displayed as known values.

The cumulative total requires every day-window from the configured tracking start to pass qualification. The 24-hour period is independent. Missing hourly observations remain unknown; zeros are filled only when actual unsampled totals and grouping prove emptiness. Older RUM data has historically sampled retention and is labeled as an estimate. The archive seals qualified days after two days, retries missing days, and preserves the previous qualified report on a failed recent collection. The new all-traffic report and archive are stored under distinct versioned keys; historical reports from other scopes are not mixed in.

Privacy: only allowlisted public page/referrer categories, country-code and device groups, hourly aggregates and quality metadata are returned. No IP addresses, visitor IDs, raw referrer URLs, account/site identifiers, or credentials are published. Use the existing private configuration and bindings for deployment. Do not add or distribute secrets.

Local test: `node --test traffic-worker/worker.test.mjs`. Standard web/MCP releases use the repository scripts.

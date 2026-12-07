# Agent Stack, Operating Model, and Monthly Costs for a Solo Software-plus-Services Founder (US/Texas, December 2026)

Research date: 2026-12-07. Anthropic facts come from the bundled `claude-api` skill reference (cached 2026-11-03), cross-checked against the live Anthropic pricing page and the API data-retention page fetched today. Other vendor prices come from vendor pages and, where noted, third-party roundups. Two Texas statute hosts (statutes.capitol.texas.gov, texas.public.law) were blocked by this session's network policy, so Texas statute details come from bill text and analyses on capitol.texas.gov found through search, plus law-firm summaries.

---

## 1. Agent frameworks and runtimes: what each does well for a solo operator

### Takeaway
For a founder already on Claude Code and the Anthropic TypeScript SDK, the lowest-overhead stack is: plain Messages API calls (structured outputs, batch) for deterministic pipelines like invoice OCR; Claude Managed Agents (beta) for hosted, scheduled, multi-step agents with built-in approval policies and hard dollar caps; and Claude Code (cloud sessions, routines/scheduled tasks, GitHub app) for engineering work. Managed Agents is not eligible for ZDR or HIPAA, so the most sensitive client data should stay on the plain Messages API. n8n or OpenAI's Agents SDK are reasonable alternatives but add a second vendor without a clear benefit.

### Cited Findings
**Anthropic's own options (four ways to build an agent)**
- Anthropic describes four approaches. (1) A manual loop on the Messages API, which you host and which suits human-in-the-loop approval, custom logging and conditional execution. (2) The SDK "Tool Runner", which supplies the loop for tools you define while you host. (3) Managed Agents (beta), where Anthropic hosts both the agent loop and a per-session sandbox, with persisted, versioned agent configs. (4) The Claude Agent SDK (`@anthropic-ai/claude-agent-sdk`), which is "Claude Code packaged as a library" with built-in Read/Write/Edit/Bash/Grep/WebSearch tools, hooks, subagents and permissions, hosted by you. — [Anthropic claude-api skill reference / Agent SDK docs](https://code.claude.com/docs/en/agent-sdk)
- Anthropic's guidance is to start at the simplest tier. Single calls and code-orchestrated workflows handle most use cases. Use agents only when the task is multi-step and hard to specify in advance, the value justifies the cost, Claude is capable at it, and errors can be caught and recovered. — [Anthropic claude-api skill reference](https://platform.claude.com/docs/en/managed-agents/overview); [Building effective agents](https://www.anthropic.com/engineering/building-effective-agents)
- **Managed Agents billing:** tokens at standard model rates plus **$0.08 per session-hour**, metered only while the session's status is `running` (idle time waiting for a message or tool confirmation is free). Web search inside a session costs $10 per 1,000 searches. There is **no batch discount** for Managed Agents. Anthropic's worked example: a 1-hour Opus 5.5 session with 50K input and 15K output tokens costs $0.58, or $0.428 with caching. — [Anthropic pricing](https://platform.claude.com/docs/en/about-claude/pricing.md)
- **Managed Agents governance features** (beta):
  - Per-tool permission policies `always_allow`, `always_ask` and `auto`. Under `auto`, a call either runs, is denied as high-risk, or pauses when the outcome is indeterminate.
  - Hard **session budgets**: a dollar cap at list price. When reached, the session pauses as `idle` with `budget_reached`, and history and sandbox are preserved.
  - **Vaults**: credentials are substituted at network egress, so the sandbox sees only a placeholder.
  - **Scheduled deployments** (cron), outcomes (a grader iterates against a rubric), and multi-agent workflows.
  - Sessions keep their history until deleted.
  — [Anthropic claude-api skill reference: managed-agents-core / tools / scheduled-deployments](https://platform.claude.com/docs/en/managed-agents/overview)
- **Managed Agents data handling:** "Not eligible for ZDR, except for self-hosted Managed Agents under Legacy ZDR. Sessions are stateful resources; transcripts persist until you delete them... Not eligible for HIPAA." — [Anthropic API and data retention](https://platform.claude.com/docs/en/manage-claude/api-and-data-retention)
- **Claude Code cloud sessions:** these run on Anthropic-managed infrastructure (claude.ai/code). Claude clones the selected GitHub repo into an isolated VM, makes changes and pushes a branch for review. GitHub access comes through the Claude GitHub App or `/web-setup`. — [Claude Code on the web docs](https://code.claude.com/docs/en/claude-code-on-the-web)
- **Claude Code routines / scheduled tasks** are available on Pro, Max, Team and Enterprise. They can run on a schedule, on API calls or on GitHub events, and are managed at claude.ai/code/routines or with `/schedule`. Importantly, routines "run as full Claude Code cloud sessions: there is no permission-mode picker and no approval prompts during a run." Admins can turn routines off for an organization. — [Claude Code routines docs](https://code.claude.com/docs/en/routines); [Scheduled tasks docs](https://code.claude.com/docs/en/web-scheduled-tasks); [Introducing routines (Apr 14, 2026)](https://claude.com/resources/articles/introducing-routines-in-claude-code)
- **MCP:** the Messages API MCP connector (`mcp_servers` plus an `mcp_toolset` tool, beta `mcp-client-2025-11-20`) is **not ZDR- or HIPAA-eligible**. Data goes to the MCP server under that server's own policies. — [Anthropic API and data retention](https://platform.claude.com/docs/en/manage-claude/api-and-data-retention); [skill reference](https://platform.claude.com/docs/en/agents-and-tools/mcp-connector)
- **OpenAI Agents SDK:** separates automatic "guardrails" (checks on input, output and tool behavior) from "human review". Tools can be marked `needs_approval=True` or given an approval-policy callback. The run then pauses and returns interruptions, and can resume from a serialized `RunState`. — [OpenAI guardrails and human review](https://developers.openai.com/api/docs/guides/agents/guardrails-approvals); [Agents SDK Python HITL](https://openai.github.io/openai-agents-python/human_in_the_loop); [Agents SDK JS HITL](https://openai.github.io/openai-agents-js/guides/human-in-the-loop)
- A secondary source says tracing is built into the OpenAI Agents SDK and on by default. I did not verify this in OpenAI's docs. — [C# Corner article](https://www.c-sharpcorner.com/article/openai-agents-sdk-part-2-how-to-build-approvals-orchestration-mcp-tracing-a/)
- **n8n Cloud:** Starter is about €20/month billed annually (about €24 monthly) for 2,500 workflow executions and 5 concurrent executions. Pro is about €50–60/month for roughly 10,000 executions (sources disagree on the exact quota) and 20 concurrent executions. Pricing counts executions regardless of complexity, and annual billing saves about 17%. — [n8n pricing](https://n8n.io/pricing); [Jetadmin n8n pricing 2026 (Sep 26, 2026)](https://www.jetadmin.io/blog/n8n-pricing/)

### Inferences
- **Mapping to the founder's workloads:**
  - Invoice OCR is a single-call extraction job. Use the Messages API with structured outputs (`output_config.format`) and inline PDFs, with no agent framework. Use the Batch API for non-urgent backlogs.
  - Case-status audits and letters work best as a code-orchestrated workflow: prompt chaining plus an evaluator step, with a human approval gate before anything is sent. Managed Agents fits if the founder wants hosted scheduling, approval policies and dollar caps without running a worker.
  - The support inbox agent is a good Managed Agents candidate (tools, multi-turn, `always_ask` on send), unless client emails carry data that needs ZDR or HIPAA. In that case, run the loop on the Messages API in their own Next.js or Supabase backend.
- Claude Code routines have no approval prompts during a run. Scope them to the repo or a branch, with PR review as the human gate, and never give them production database credentials or client data.
- Use n8n or Zapier only for glue such as webhooks between SaaS tools. They add another processor of client data and another per-execution bill. The Anthropic stack already covers scheduling, approvals and budgets.
- LangGraph is mainly useful for complex, stateful, multi-branch graphs in Python. For a TypeScript, Next.js and Supabase app run by one person, it adds abstraction that Anthropic's guidance explicitly warns against ("start with LLM APIs directly"). This is an inference; I found no source on its fit for solo operators.

### Gaps
- No sourced 2026 pricing or feature details were gathered for Make, Zapier AI agents or LangGraph/LangSmith.
- Claude Code subscription prices come from third-party blogs: Pro $20, Max 5x $100, Max 20x $200 ([Superblocks](https://www.superblocks.com/blog/claude-code-pricing); [eesel](https://www.eesel.ai/blog/claude-code-pricing)). I could not reach Anthropic's own plan page. One source ([fast.io](https://fast.io/resources/claude-code-pricing-guide/)) claims that from June 15, 2026, automated Claude Code usage (GitHub Actions, headless runs) draws from a separate monthly credit pool equal to the plan price. This is single-source and unverified, as is whether it covers routines.
- The Managed Agents self-hosted pricing is "contact your account team" ([pricing](https://platform.claude.com/docs/en/about-claude/pricing.md)).

---

## 2. LLM API pricing and realistic monthly spend

### Takeaway
Current Claude list prices per million tokens (input/output) are: Opus 5.5 $4/$20, Sonnet 5.5 $2/$10, Haiku 5.5 $0.10/$0.50 (for prompts up to 100K tokens). Batch is 50% off, and cache reads cost 0.05x input on Opus 5.5 and Sonnet 5.5. At the requested volumes, the whole LLM bill is small: about $3–$35/month for invoice OCR, $3–$160 for 1,000 letters or audits, and $1–$30 for 300 support emails, depending on model tier. LLM cost is not the constraint. Human review time and compliance are.

### Cited Findings
**Anthropic (first-party API list prices, USD per MTok)** — [Anthropic pricing page](https://platform.claude.com/docs/en/about-claude/pricing.md)

| Model | Input | 5-min cache write | 1-hour cache write | Cache read | Output | Batch in/out |
|---|---|---|---|---|---|---|
| Claude Opus 5.5 (`claude-opus-5-5`) | $4 | $5 | $8 | $0.20 (0.05x) | $20 | $2 / $10 |
| Claude Sonnet 5.5 (`claude-sonnet-5-5`) | $2 | $2.50 | $4 | $0.10 (0.05x) | $10 | $1 / $5 |
| Claude Haiku 5.5 (`claude-haiku-5-5`), prompt ≤100K | $0.10 | $0.125 | $0.20 | $0.01 | $0.50 | $0.05 / $0.25 |
| Claude Haiku 5.5, prompt >100K | $0.50 | $0.625 | $1 | $0.05 | $2.50 | $0.25 / $1.25 |
| Claude Fable 5.2 (top tier) | $8 | $10 | $16 | $0.20 | $40 | $4 / $20 |
| Claude Haiku 4.5 (prior gen) | $1 | $1.25 | $2 | $0.10 | $5 | $0.50 / $2.50 |

- Batch API: 50% off input and output. Batch and caching discounts stack. Fast mode is not available with Batch. — [Anthropic pricing](https://platform.claude.com/docs/en/about-claude/pricing.md)
- US-only inference (`inference_geo: "us"`) adds a **1.1x multiplier** on all token categories for Claude 4.6 and later models. — [Anthropic pricing](https://platform.claude.com/docs/en/about-claude/pricing.md)
- Claude 4.7 and later models use a newer tokenizer that produces about 30% more tokens for the same text. The full 1M context is billed at standard rates, except Haiku 5.5 above 100K. — [Anthropic pricing](https://platform.claude.com/docs/en/about-claude/pricing.md)
- The Claude API has no free tier. The minimum credit purchase is $5. Max, Ultra and Team plans include some monthly API credits. — [Anthropic pricing FAQ](https://platform.claude.com/docs/en/about-claude/pricing.md)
- Opus 5.5 always thinks (thinking can't be disabled). Its default effort is `medium`, and thinking tokens are billed as output. Haiku 5.5 runs adaptive thinking by default. — [Anthropic claude-api skill reference](https://platform.claude.com/docs/en/about-claude/models/overview)
- Caching breaks even after 1 read for 5-minute writes and after 2 reads for 1-hour writes. — [Anthropic pricing](https://platform.claude.com/docs/en/about-claude/pricing.md)

**OpenAI (alternative)** — from OpenAI's pricing pages as summarized by search. I did not fetch them directly.
- GPT-5.5: $5.00 input, $0.50 cached input, $30.00 output per MTok. GPT-5.4: $2.50 / $0.25 / $15.00. GPT-5.4 mini: $0.75 / $0.075 / $4.50. These are standard-tier rates for contexts under 270K. The Batch API is 50% off, and "priority processing" was renamed Fast mode on July 30, 2026. — [OpenAI API pricing](https://openai.com/api/pricing/); [OpenAI developer pricing docs](https://developers.openai.com/api/docs/pricing)

### Inferences: monthly spend estimates (my assumptions, not sourced)
Token assumptions (stated so they can be adjusted). An invoice is 1–2 PDF pages, roughly 7,500 input tokens including the system prompt and schema, plus about 1,800 output tokens (JSON plus thinking). A case audit or letter is about 13,000 input tokens (case notes plus a 3,000-token cacheable instruction block) and about 3,500 output tokens. A support email is about 3 tool turns per thread, with about 33,000 cumulative input (about 24,000 of it cache reads) and about 2,500 output.

| Workload (volume/month) | Opus 5.5 | Sonnet 5.5 | Haiku 5.5 | Notes |
|---|---|---|---|---|
| (a) Invoice OCR, 500 docs | ~$33 (batch ~$17) | ~$17 (batch ~$8) | ~$1 | Per doc: Opus ~$0.066, Sonnet ~$0.033, Haiku ~$0.002. Budget 2–3x for retries, verification passes and long invoices. Comparison: GPT-5.5 ~$46, GPT-5.4 mini ~$7 (tokenizers differ, so approximate). |
| (b) Case-status audits/letters, 1,000 | ~$110–120 single-pass (batch ~$60); ~$160 if agentic multi-turn with caching | ~$60 (batch ~$30) | ~$3 | Managed Agents runtime adds only ~$3 (1,000 × ~2 min running × $0.08/hr). |
| (c) Support/inbox agent, 300 emails | ~$27 | ~$14 | <$1 | At ~10 emails/day, the 5-minute cache mostly helps within one thread's loop, not across emails. |
| **Total** | **~$170–220** | **~$90–110** | **~$5** | A mixed routing setup (Haiku for triage and extraction, Sonnet for drafting, Opus to review flagged items) likely lands at **~$40–90/month**. |

- Even at 3x these estimates, the LLM line stays under about $650/month at the stated volumes. It will be dwarfed by the founder's time spent reviewing output.
- Batch is attractive for nightly OCR or audit runs. But batch inputs are retained for 29 days and are not ZDR-eligible (see Q5). For privileged legal data, the 50% saving (about $30–60/month here) may not be worth the retention.
- Choose the model tier per route with a small eval set rather than on price alone. Extraction accuracy errors on invoices or legal letters cost far more than the per-document difference.

### Gaps
- Per-page token cost for PDF and image input was not verified this session, so the invoice token count is an assumption. Run `count_tokens` on 20 real invoices to calibrate.
- OpenAI prices come from search summaries, not a direct page fetch. OpenAI batch cached-input rates were not confirmed.
- No Google Gemini pricing was gathered.

---

## 3. Business-function tooling and 2026 prices for a solo operator

### Takeaway
A lean stack is Vercel Pro ($20/mo), Supabase (Pro for launch; Team at $599/mo only when SOC 2 report access or the HIPAA add-on is needed), Stripe (no monthly fee; Billing 0.7%, Tax 0.5%), Resend ($0–20/mo) or Postmark ($15/mo), Sentry (free, then $26/mo), Xero ($27/mo) or QuickBooks ($38/mo), and Twilio 10DLC only if texting is required (about $20–65 one-time plus $2–10/mo). Cold outbound email must not go through the transactional sending domain.

### Cited Findings
**Hosting and backend**
- **Vercel Pro:** a $20/month platform fee that includes $20 of usage credit and one paid deploying seat. Additional deploying seats are $20/month each, viewer seats are free, and usage (Active CPU, Blob, cache reads) is billed on top. — [Vercel Pro plan docs](https://vercel.com/docs/plans/pro-plan); [Vercel pricing](https://vercel.com/pricing)
- **Supabase Team:** from $599/month per organization. It includes SOC 2 and ISO 27001 (report access), and HIPAA is a paid add-on. Plans can't be mixed within one organization. Enterprise is custom. No source gave the HIPAA add-on price. — [Supabase pricing](https://supabase.com/pricing); [Jetadmin Supabase pricing 2026](https://www.jetadmin.io/blog/supabase-pricing-2026-guide-to-plans-limits-and-real-world-costs/)

**Payments and billing**
- **Stripe Billing:** 0.7% of billing volume (pay-as-you-go), shown on Stripe's regional pricing pages. — [Stripe pricing (SG)](https://stripe.com/id-sg/pricing); [Stripe pricing (JP)](https://stripe.com/en-jp/pricing)
- **Stripe Tax:** pay-as-you-go is 0.5% of volume processed in jurisdictions where you are registered. The base includes the tax amount. Registrations and filing require a Tax subscription. — [Stripe Tax pricing support](https://support.stripe.com/questions/understanding-stripe-tax-pay-as-you-go-pricing)

**Email (transactional and marketing)**
- **Resend:** Free is 3,000 emails/month. Pro is $20/month for 50,000 emails, with $0.90 per 1,000 over. — [Resend pricing](https://resend.com/pricing)
- **Postmark:** Basic is $15/month for 10,000 emails ($1.80 per 1,000 over). Pro is $16.50, with $1.30 per 1,000 over and dedicated IPs at $50/month for senders at 300K+ emails. Platform is $18; sources conflict on its overage ($1.20 vs $1.80). — [Postmark pricing](https://postmarkapp.com/pricing); [Postmark update on Pro/Platform at lower volumes](https://postmarkapp.com/blog/new-we-made-pro-and-platform-tier-features-accessible-to-lower-volume-email-plans)
- **Google/Yahoo/Microsoft bulk sender rules:**
  - Gmail treats senders of about 5,000+ messages a day to Gmail accounts as bulk senders; Yahoo uses its own criteria, and Microsoft's threshold is commonly listed as 5,000+/day per domain.
  - SPF, DKIM and DMARC are required.
  - Spam complaint rate must stay under 0.3%, with under 0.1% recommended.
  - One-click unsubscribe is required by Gmail and Yahoo, honored within 2 days. Microsoft's requirement is disputed between sources.
  - Enforcement: Google and Yahoo from February 2024, Microsoft from May 5, 2025.
  - One source says Gmail began rejecting or rate-limiting non-compliant mail more aggressively from November 2025 (single-source).
  — [Google sender guidelines FAQ](https://support.google.com/a/answer/14229414); [MarTech](https://martech.org/new-rules-for-bulk-email-senders-from-google-yahoo-what-you-need-to-know/); [Microsoft Learn bulk sender requirements](https://learn.microsoft.com/dynamics365/customer-insights/journeys/requirements-for-bulk-senders); [EasyDMARC](https://easydmarc.com/blog/google-yahoo-microsoft-icloud/)

**SMS (Twilio A2P 10DLC)**
- **Brand registration:**
  - Sole-proprietor and low-volume standard brands: $4.50 one-time.
  - Standard brand: $46 one-time, which includes $41.50 secondary vetting. It was $44 before August 1, 2025.
- **Campaign vetting:** $15 per campaign, non-refundable, with no charge for resubmissions.
- **Monthly campaign fee:** $2 for sole proprietors; $1.50–$10 for low-volume standard and standard, depending on use case.
- **Political vetting** is separate: $66–$96 per year.
— [Twilio A2P 10DLC fees support article](https://support.twilio.com/hc/en-us/articles/1260803965530); [Twilio campaign vetting FAQ](https://support.twilio.com/hc/en-us/articles/11587910480155-A2P-10DLC-Campaign-Vetting-FAQ); [Twilio brand registration docs](https://www.twilio.com/docs/trust-hub/registrations/a2p-10dlc-brand)

**Bookkeeping**
- **QuickBooks Online (US):** Simple Start $38/month, Essentials $85, Plus $140, Advanced $340. Promotions often give 50% off for 3 months. — [NerdWallet QuickBooks pricing 2026](https://www.nerdwallet.com/article/small-business/business-software/how-much-does-quickbooks-cost)
- **Xero (US):** plans rose to $27, $59 and $97/month on October 1, 2026, with no per-user fees. The entry plan ("Early") caps you at 20 invoices and 5 bills per month. — [Xero pricing](https://xero.com/pricing-plans/); [Beancount comparison (Aug 2026)](https://beancount.io/blog/2026/08/21/xero-vs-quickbooks-online-2026-comparison-guide)

**Monitoring**
- **Sentry:** Developer is free (1 user, 5,000 errors/month). Team is $26/month annual (about $29 monthly) with 50K errors and unlimited users. Business is $80/month. Team overage is tiered at about $0.0003625 per error for 50K–100K. — [Sentry pricing](https://sentry.io/pricing); [Last9 Sentry pricing breakdown](https://last9.io/blog/sentry-pricing/)

**Phone / AI receptionist**
- Third-party 2026 roundups put AI receptionists at roughly $25–$300/month for small businesses, with most paying about $50–$200. Examples cited: Smith.ai Business Pro at $99/month for 220 minutes, and RingCentral AI Receptionist at $49/month for 100 minutes. Pricing models vary (flat, per-minute, per-call). — [GetVoIP AI receptionist pricing](https://getvoip.com/blog/ai-receptionist-pricing/); [CloudTalk AI answering cost](https://www.cloudtalk.io/blog/how-much-does-ai-answering-service-cost/); [OnceHub answering service cost](https://www.oncehub.com/blog/answering-service-cost)

### Inferences
- **Cold outbound:** a solo founder will rarely hit 5,000/day. Still, run cold outbound from a separate domain or subdomain with its own SPF, DKIM and DMARC, never from the transactional domain used for invoices and password resets. Postmark and Resend are built for transactional and opted-in mail. Check their acceptable-use policies before sending cold email (not verified here).
- **SMS:** only take on 10DLC if clients need text notifications. Sole-proprietor registration is cheapest ($4.50 + $15 + $2/mo) but limited. A standard brand is about $61 one-time plus about $10/mo before per-message and carrier fees.
- **Supabase Team at $599/month** is the single largest step-change in the stack. Defer it until a customer contract requires SOC 2 report access from subprocessors or a BAA.
- **Support inbox:** Gmail or Google Workspace plus the founder's own agent (Gmail API) is likely cheaper than a helpdesk SaaS at 300 emails/month. This is an inference; no helpdesk pricing was gathered.

### Gaps
- Not verified this session:
  - Supabase Pro price (widely reported as $25/month plus compute) and the price of the HIPAA add-on.
  - Stripe US card processing rate (commonly 2.9% + 30¢).
  - Vercel Hobby's non-commercial-use restriction.
- No sourced 2026 prices for:
  - CRM (HubSpot Starter, Attio, Folk).
  - E-signature (Dropbox Sign, DocuSign, BoldSign).
  - Product analytics (PostHog, Plausible, Vercel Analytics).
  - Helpdesks (Help Scout, Front, Plain).
  - Google Workspace.
  - AI bookkeeping services (e.g., Pilot, Bench successors).
- No sourced 2026 per-message carrier surcharges or phone-number fees for Twilio.
- AI receptionist figures are vendor-adjacent blog estimates, not vendor price pages.

---

## 4. Operating model for "one human + agents"

### Takeaway
Build workflows before agents. Give each agent narrow tools and scoped credentials. Put a human approval gate on anything that leaves the building (client letters, emails, filings, payments, deletions). Enforce hard budgets and iteration limits. Log every run and review it daily. Anthropic, OWASP and OpenAI all converge on human approval for high-impact or hard-to-reverse actions.

### Cited Findings
- **Anthropic, "Building effective agents" (Dec 19, 2024):**
  - Find "the simplest solution possible, and only increas[e] complexity when needed."
  - Workflows (predefined code paths) suit well-defined tasks; agents suit open-ended ones.
  - Named patterns: prompt chaining with programmatic "gates", routing, parallelization (sectioning and voting), orchestrator-workers, and evaluator-optimizer.
  - Agents should gather ground truth from the environment at each step and can pause for human feedback at checkpoints or when blocked. They should have stopping conditions such as a maximum number of iterations.
  - Test in sandboxes, and use a separate model instance to screen inputs; this works better than one call doing both guardrails and the core task.
  - Invest in the agent-computer interface: clear tool docs and "poka-yoke" tools that are hard to misuse.
  - The page now notes that its tooling has changed and points to the Managed Agents docs.
  — [Anthropic: Building effective agents](https://www.anthropic.com/engineering/building-effective-agents)
- **OWASP Top 10 for LLM Applications 2025:**
  - LLM01 is Prompt Injection.
  - LLM06 is Excessive Agency, caused by excessive functionality, permissions or autonomy.
  - Mitigations: minimize tools and permissions, require human approval for major or sensitive actions, and keep an audit log.
  - A 2026 edition reportedly moves Excessive Agency to #3. It advises limiting permissions to the current request and reserving human approval for high-impact or hard-to-reverse actions.
  — [HackerOne on OWASP LLM 2025](https://www.hackerone.com/blog/owasp-top-10-llms-2025-how-genai-risks-are-evolving); [CSO Online](https://www.csoonline.com/article/575497/owasp-lists-10-most-critical-large-language-model-vulnerabilities.html); [CSA on OWASP 2026](https://cloudsecurityalliance.org/articles/the-owasp-top-10-for-llm-applications-2026-what-changed-and-why-it-matters)
- **OpenAI:** approvals are "the human-in-the-loop path for tool calls"; the model may decide an action is needed, but the run pauses until a person approves or rejects. — [OpenAI guardrails and human review](https://developers.openai.com/api/docs/guides/agents/guardrails-approvals)
- **Anthropic Managed Agents mechanisms:**
  - Per-tool `always_ask` / `always_allow` / `auto` policies.
  - `user.tool_confirmation` round-trips.
  - Hard dollar session budgets, which pause at the cap.
  - Deployment-level budgets for scheduled runs.
  - A session viewer in the Console.
  - OpenTelemetry trace export.
  — [Anthropic claude-api skill reference](https://platform.claude.com/docs/en/managed-agents/overview)
- **Messages API mechanisms:**
  - `task_budget` (beta) is an advisory token ceiling so the model paces itself in an agentic loop.
  - `max_tokens` is the hard per-response cap.
  - Anthropic recommends the manual loop (rather than the Tool Runner) when you need human-in-the-loop approval, custom logging or conditional execution.
  — [Anthropic claude-api skill reference](https://platform.claude.com/docs/en/build-with-claude/overview)
- **Claude Code routines** run with no approval prompts during a run, so their human gate is the pushed branch or PR. — [Claude Code routines docs](https://code.claude.com/docs/en/routines)

### Inferences: a concrete operating model
1. **Task queue in Supabase:** a `tasks` table (type, client_id, status: `queued → drafted → needs_review → approved → sent/failed`, model, cost_usd, trace_id). Agents only ever move tasks to `needs_review`. Only the human (or a narrowly defined auto-approve rule) moves them to `approved`, and a separate, dumb sender process executes `approved` items.
2. **Approval tiers:**
   - **Auto:** internal reads, extraction to draft records, classification and tagging.
   - **Human-gated:** anything client- or third-party-facing (letters, emails, SMS), money movement, deleting data, changing case status in a system of record, and anything legal or financial in substance.
   - Start everything gated. Relax a route to auto only after a few weeks of clean review history.
3. **Daily routine (30–60 min):**
   - Morning: review the `needs_review` queue in a single dashboard, batch-approve, and edit outliers.
   - Scan the error and cost dashboard (Sentry, plus per-route token spend).
   - Spot-check about 5% of auto-approved items.
   - Weekly: rerun a small eval set (20–50 golden examples per route) after any prompt or model change.
4. **Separate agents by permission scope:**
   - An *intake/extraction* agent with read-only access to uploaded documents and write access only to a staging table.
   - A *drafting* agent with no send capability.
   - A *sender* that is deterministic code, not an LLM.
   - A *dev* agent (Claude Code) with repo access only, no production credentials, and synthetic data.
   - Each gets its own API key or Supabase role (RLS), so one key's compromise is contained.
5. **Cost caps:**
   - An Anthropic Console spend limit per workspace.
   - Managed Agents session and deployment budgets.
   - `max_tokens` and iteration caps in code.
   - A per-client monthly token budget tracked in the task table.
6. **Logging:** persist inputs, outputs, tool calls, model ID, cost and approver for every task. This doubles as the audit log that law-firm customers will ask for.

### Gaps
- I did not find a published, quantitative practitioner study on approval-rate thresholds (when to remove a human gate) for small businesses.
- I did not read the primary OWASP document; the wording above comes from secondary summaries.

---

## 5. Security and compliance guardrails when agents touch client data

### Takeaway
The main technical risks are prompt injection through untrusted documents and emails, and over-privileged agents. The main contractual and regulatory items are:
- Anthropic data-handling choices. Plain Messages API calls (including inline PDFs and prompt caching) can be covered by ZDR or HIPAA readiness. Batch, Files API, MCP connector, code execution and Managed Agents cannot.
- The Texas breach law. Notify affected individuals within 60 days, and notify the Texas AG within 30 days if 250 or more Texans are affected.
- The Texas Data Privacy and Security Act (TDPSA). It likely exempts a tiny company under the SBA small-business definition, except for the consent requirement before selling sensitive data.
- Law-firm customers' ethics-driven vendor diligence (ABA Formal Opinion 512).

### Cited Findings
**Anthropic data retention / ZDR / HIPAA** — [Anthropic API and data retention](https://platform.claude.com/docs/en/manage-claude/api-and-data-retention)
- Retained data is "never used for model training without your express permission". "Conversation content (your prompts and Claude's outputs) is not retained by default". The exception is Covered Models (Fable/Mythos 5.x), which require 30-day retention.
- Flagged content or a legal hold can be retained up to 2 years regardless of arrangement.
- Legacy ZDR is by request to sales and is enabled per organization. ZDR organizations can't call the API from a browser (CORS is blocked), so calls must come from the back end.
- ZDR-eligible (and HIPAA-eligible): the Messages API, PDF support (inline), prompt caching, structured outputs (only the JSON schema is cached, for up to 24 hours), citations, thinking, the memory tool (client-side), and token counting.
- **Not** ZDR-eligible:
  - **Batch** (29-day retention).
  - **Files API** (retained until deleted).
  - **MCP connector.**
  - **Code execution** (up to 30 days).
  - **Agent Skills.**
  - **Message threads.**
  - **Managed Agents** (transcripts persist until deleted; self-hosted Managed Agents under Legacy ZDR is the exception).
  - Console/playground use.
  - Claude consumer plans (Free/Pro/Max/Ultra), *including Claude Code used on those plans*.
- **HIPAA readiness:** self-serve in the Console with Anthropic's standard BAA. It is permanent once enabled and enforced per organization (non-eligible features return 400). Claude Code is not covered. PHI must not appear in JSON schema definitions.
- Dynamic-filtering web search and web fetch (the `_20260209`+ versions) are not ZDR-eligible by default. Setting `allowed_callers: ["direct"]` turns dynamic filtering off.

**Prompt injection and least privilege**
- OWASP LLM01 (prompt injection) mitigations include least-privilege access to data sources the model reads and a human-in-the-loop for the most sensitive operations. — [CSO Online](https://www.csoonline.com/article/575497/owasp-lists-10-most-critical-large-language-model-vulnerabilities.html); [HackerOne](https://www.hackerone.com/blog/owasp-top-10-llms-2025-how-genai-risks-are-evolving)
- Anthropic recommends a separate model instance to screen inputs. — [Building effective agents](https://www.anthropic.com/engineering/building-effective-agents)
- Managed Agents vaults keep credentials out of the sandbox (substituted at egress). Mid-conversation `role: "system"` messages are Anthropic's documented operator channel, separate from user or tool content. — [Anthropic claude-api skill reference](https://platform.claude.com/docs/en/managed-agents/overview)

**Texas Identity Theft Enforcement and Protection Act, Bus. & Com. Code ch. 521**
- §521.053 (as amended by HB 3746, 2021, and SB 768, 2023, effective Sept 1, 2023):
  - Individuals must be notified within **60 days** after the breach is determined.
  - If the breach involves **≥250 Texas residents**, the Texas AG must be notified "as soon as practicable and not later than **30 days**". This was shortened from 60 days by SB 768.
  - The AG notice is filed through the AG's electronic form, and the AG posts a public listing of breaches.
  — [SB 768 enrolled text](https://capitol.texas.gov/tlodocs/88R/billtext/html/SB00768F.htm); [SB 768 bill analysis](https://capitol.texas.gov/tlodocs/88R/analysis/html/SB00768F.htm); [Davis Wright Tremaine summary](https://dwt.com/blogs/privacy--security-law-blog/2023/06/texas-data-breach-notification-law-update); [HB 3746 (2021) text](https://capitol.texas.gov/tlodocs/87R/billtext/html/HB03746F.htm)

**Texas Data Privacy and Security Act (TDPSA), Bus. & Com. Code ch. 541, effective July 1, 2024**
- Small businesses "as defined by the [federal] Small Business Administration" are generally exempt. The exception: a small business must obtain the consumer's consent before *selling* that consumer's sensitive data. — [Texas AG TDPSA page](https://www.texasattorneygeneral.gov/consumer-protection/file-consumer-complaint/enforcing-privacy-and-data-security-laws-protect-texans/texas-data-privacy-and-security-act); [BakerHostetler on the small-business exception](https://bakerlaw.com/insights/texas-data-privacy-and-security-act-decoding-the-small-business-exception)
- The SBA test is industry-specific (by NAICS code), using employee count or annual receipts. — [BakerHostetler](https://bakerlaw.com/insights/texas-data-privacy-and-security-act-decoding-the-small-business-exception)
- The AG has exclusive enforcement authority, must give written notice and a **30-day cure period**, and there is **no private right of action**. — [Texas AG TDPSA page](https://www.texasattorneygeneral.gov/consumer-protection/file-consumer-complaint/enforcing-privacy-and-data-security-laws-protect-texans/texas-data-privacy-and-security-act); [Texas State Law Library](https://sll.texas.gov/spotlight/2024/07/texas-data-privacy-and-security-act)

**Law-firm customers**
- ABA Formal Opinion 512 (July 29, 2024) holds that a lawyer's Rule 1.6 duty to protect client information extends to generative AI use. It analogizes to state ethics opinions on cloud computing and outsourcing, which is how vendor due-diligence duties come in. It does not make informed consent a blanket requirement for all AI use. — [ABA Business Law Today](https://www.americanbar.org/groups/business_law/resources/business-law-today/2024-october/aba-ethics-opinion-generative-ai-offers-useful-framework/); [ABA Litigation section](https://www.americanbar.org/groups/litigation/resources/newsletters/ethics-professionalism/generative-ai-lawyers-part-2-maintaining-confidentiality/?mode=list); [Harvard JOLT digest](https://jolt.law.harvard.edu/digest/ai-confidentiality-and-the-stratified-legal-profession)

### Inferences: recommended guardrails
- **Data-path design for sensitive legal/financial data:**
  - Send documents inline (base64 PDF) on the Messages API from the server.
  - Avoid the Files API, Batch, MCP connector, code execution and Managed Agents for privileged content, unless the client has agreed to the stated retention.
  - Request Legacy ZDR from Anthropic once revenue justifies it.
  - Do not use Fable or Mythos models (30-day retention required) for client data.
  - Use `inference_geo: "us"` (+10%) if customers ask for US-only processing.
- **Claude Code on a consumer Pro or Max plan is outside ZDR and HIPAA.** Develop against synthetic or redacted fixtures, never real client exports.
- **Prompt-injection controls:**
  - Treat every uploaded document and inbound email as untrusted data.
  - The extraction agent gets no tools that send, delete or browse.
  - Use structured outputs so the result is constrained to a schema.
  - Validate extracted fields in code (totals, dates, case-number formats).
  - Add a cheap Haiku-class screening pass that flags instructions-in-content.
  - Keep a human gate on all outbound communication.
  - Never let model output choose recipients or URLs without an allowlist.
- **Least privilege:**
  - Separate Anthropic workspaces and keys per agent or environment.
  - Supabase RLS, with a service-role key only in the deterministic sender.
  - Per-client storage buckets.
  - Short-lived signed URLs.
  - Rotate keys, and use Managed Agents vaults where agents call external APIs.
- **SOC 2 expectations:** small SMB and law-firm customers more often send a security questionnaire than demand a SOC 2 report from a one-person vendor. Expect questions on encryption, access control, MFA, subprocessor list (Anthropic, Supabase, Vercel), data retention, breach notification terms and AI training use. A written security policy, subprocessor DPAs, and the vendors' own SOC 2 reports (Supabase Team includes report access) usually suffice until larger deals. This is an inference; no source was found quantifying it.
- **Texas breach readiness:**
  - Keep an incident-response runbook with the 60-day individual and 30-day AG deadlines.
  - Log enough to determine which Texas residents were affected.
  - Contractually require clients' data to be notified "without undue delay" when acting as their service provider. Ch. 521 has a separate duty for entities that maintain data owned by others (statute text not verified this session).
- **TDPSA:** a solo company almost certainly meets the SBA size standard, so it is generally exempt. Still, never sell sensitive data. Law-firm and SMB customers that are themselves covered may flow TDPSA processor terms down by contract.

### Gaps
- §521.053 full current text, §521.052 "reasonable procedures" wording, and §521.151 penalties were **not verified**. Both statutes.capitol.texas.gov and texas.public.law were blocked by this session's network allowlist. The commonly cited figures are $2,000–$50,000 per violation, and up to $100 per individual per day for late notice capped at $250,000 per breach. These are from training knowledge and unverified; confirm against the statute.
- The TDPSA per-violation civil penalty amount and any universally applicable provisions were not verified.
- The SBA size standard for the founder's NAICS code (e.g., 541511 Custom Computer Programming, or 541110 Offices of Lawyers if structured as legal services) was not looked up.
- Texas Professional Ethics Committee opinions on lawyers' generative-AI use, which would shape Texas law-firm clients' vendor diligence, were not retrieved.
- Primary text of ABA Formal Opinion 512 was not read; findings come from ABA-published and secondary summaries.
- No source was found quantifying how often small law firms or SMBs require SOC 2 Type II from a tiny vendor, or what compliance-automation tools (Vanta, Drata, Secureframe) cost in 2026.
- Whether the founder's services implicate unauthorized-practice-of-law rules (drafting letters for case audits) was out of scope and not researched.

---

## 6. Sample monthly budget: pre-revenue, ~20 customers, ~100 customers

### Takeaway
A lean stack runs about **$90–235/month pre-revenue**, about **$300–830/month at ~20 customers**, and about **$830–3,900/month at ~100 customers** (typical ~$1,200–2,500), plus Stripe's percentage fees. The biggest jumps are Supabase Team ($599) and any compliance or ZDR commitments, not LLM tokens.

### Cited Findings
Price inputs used below, each sourced in Q2/Q3:
- Claude Opus 5.5 / Sonnet 5.5 / Haiku 5.5 token rates and the Managed Agents $0.08/session-hour runtime ([Anthropic pricing](https://platform.claude.com/docs/en/about-claude/pricing.md)).
- Vercel Pro $20 + $20/seat ([Vercel](https://vercel.com/docs/plans/pro-plan)).
- Supabase Team $599 ([Supabase](https://supabase.com/pricing)).
- Stripe Billing 0.7% and Tax 0.5% ([Stripe](https://stripe.com/id-sg/pricing); [Stripe Tax](https://support.stripe.com/questions/understanding-stripe-tax-pay-as-you-go-pricing)).
- Resend Free/$20 ([Resend](https://resend.com/pricing)); Postmark $15 ([Postmark](https://postmarkapp.com/pricing)).
- Sentry Free/$26 ([Sentry](https://sentry.io/pricing)).
- Xero $27–59 and QuickBooks $38–85 ([Xero](https://xero.com/pricing-plans/); [NerdWallet](https://www.nerdwallet.com/article/small-business/business-software/how-much-does-quickbooks-cost)).
- Twilio 10DLC fees ([Twilio](https://support.twilio.com/hc/en-us/articles/1260803965530)).
- AI receptionist $49–99 ([GetVoIP](https://getvoip.com/blog/ai-receptionist-pricing/)).
- n8n Starter about €20 ([n8n](https://n8n.io/pricing)).
- Claude Pro $20 / Max $100–200, from third-party sources ([Superblocks](https://www.superblocks.com/blog/claude-code-pricing)).

### Inferences: budget tables (my estimates; items marked * are unverified prices)

**Stage 1: Pre-revenue (building and piloting)**

| Item | Monthly |
|---|---|
| Claude Code (Pro $20 or Max 5x $100) | $20–100 |
| Anthropic API (dev/testing, pilot traffic) | $10–30 |
| Vercel Pro (Hobby is likely restricted to non-commercial use*) | $20 |
| Supabase Free → Pro* | $0–25 |
| Resend Free / Sentry Developer | $0 |
| Bookkeeping (Xero Early $27 / QBO Simple Start $38) | $27–38 |
| Domain, Google Workspace* | ~$10–20 |
| **Total** | **~$90–235** |

**Stage 2: ~20 customers (OCR + letters + inbox agent at roughly the volumes in Q2)**

| Item | Monthly |
|---|---|
| Claude Code Max | $100–200 |
| Anthropic API (mixed routing to Opus everywhere) | $50–220 |
| Managed Agents runtime (if used) | <$10 |
| Vercel Pro (+usage) | $20–40 |
| Supabase Pro + compute* | $25–75 |
| Resend Pro or Postmark Basic | $15–20 |
| Sentry Team | $26 |
| Bookkeeping (Xero Standard $59 / QBO Essentials $85) | $59–85 |
| AI receptionist (optional) | $0–99 |
| Twilio 10DLC (optional; one-time $20–65 setup) + messages* | $0–30 |
| n8n Starter (optional glue) | $0–25 |
| **Total** | **~$295–830**, plus Stripe ≈ card fees + 0.7% Billing + 0.5% Tax |

**Stage 3: ~100 customers (5x volumes)**

| Item | Monthly |
|---|---|
| Claude Code Max 20x | $200 |
| Anthropic API (mixed to Opus-heavy; ~5x Stage 2) | $250–1,100 |
| Vercel Pro (+usage, maybe 1 contractor seat) | $40–100 |
| Supabase Pro + larger compute*, **or** Team ($599) if SOC 2 report access or HIPAA is required | $100–650+ |
| Email (Resend Pro/Scale or Postmark higher tier) | $20–90 |
| Sentry Team (with overage) | $26–80 |
| Bookkeeping (plus possibly an outsourced bookkeeper; not sourced) | $85–400 |
| AI receptionist | $99–200 |
| Twilio | $10–100 |
| Compliance tooling / security questionnaire support (not sourced; often annual) | $0–1,000 |
| **Total** | **~$830–3,900**; typical ~$1,200–2,500 |

- Across all stages, LLM tokens stay a minority of spend. Model choice should therefore optimize quality and review time, not token price.
- Annual commitments (Xero, Sentry annual, n8n annual) shave roughly 15–20%.
- QuickBooks promos and Max-plan API credits can offset early costs.

### Gaps
- Unverified line items (marked *): Supabase Pro and compute pricing; Google Workspace pricing; Vercel Hobby commercial-use terms; Twilio per-message and number fees.
- Not priced at all: CRM, e-signature, analytics and helpdesk (see Q3 gaps).
- Insurance (cyber/E&O), legal review of client contracts, and compliance automation costs were not researched. These can be material for a vendor handling legal and financial data.

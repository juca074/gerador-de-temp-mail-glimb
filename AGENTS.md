<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

## Project rules
- Mail data is proxied server-side from the MailHiHi API (`src/lib/mailhihi.server.ts`); never call it from the browser so inputs are validated against the live domain list.
- Message HTML is sanitized server-side AND rendered in a script-less sandboxed iframe with a strict CSP; keep both layers.
- API keys: plaintext returned once at creation, only SHA-256 stored; limits (keys, domains, rate, monthly quota) are enforced in SECURITY DEFINER SQL functions, not in the client.
- Caller identity comes only from the auth session or API key; never trust identity headers from the client.
- Theme: light default, `data-theme` on the document root and `glimb:theme` in localStorage, restored before paint in `__root.tsx`. Reuse the shared ThemeProvider/ThemeToggle; keep logo and favicon in sync.
- Persist validated provider-domain snapshots in Lovable Cloud, with bounded freshness and fallback; never share pending promises or request I/O between invocations, because Workers may cancel the originating request.

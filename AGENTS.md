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

- Initialize Reown AppKit only in a client-loaded module and bridge its EIP-1193 provider into the existing ethers wallet flow, because this app uses TanStack SSR and ethers.
- Keep portal pages as file-based TanStack routes and share certificate/query logic through small portal components, because typed links and nested portal detail pages depend on route files.

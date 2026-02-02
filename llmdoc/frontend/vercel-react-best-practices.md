# Vercel React Best Practices

**Scope:** Frontend / UI Agents
**Source:** Vercel Engineering Guidelines (January 2026)

This document contains performance optimization rules for React and Next.js applications. Rules are prioritized by impact.

---

## 1. Eliminating Waterfalls (CRITICAL)

Waterfalls are the #1 performance killer. Each sequential await adds full network latency.

### Promise.all() for Independent Operations

**Incorrect:** Sequential execution

```typescript
const user = await fetchUser();
const posts = await fetchPosts();
const comments = await fetchComments();
```

**Correct:** Parallel execution

```typescript
const [user, posts, comments] = await Promise.all([
  fetchUser(),
  fetchPosts(),
  fetchComments(),
]);
```

### Defer Await Until Needed

Move await operations into branches where they're actually used.

**Incorrect:**

```typescript
async function handleRequest(userId: string, skipProcessing: boolean) {
  const userData = await fetchUserData(userId); // Blocks even if skipped
  if (skipProcessing) return { skipped: true };
  return processUserData(userData);
}
```

**Correct:**

```typescript
async function handleRequest(userId: string, skipProcessing: boolean) {
  if (skipProcessing) return { skipped: true };
  const userData = await fetchUserData(userId); // Only when needed
  return processUserData(userData);
}
```

### Strategic Suspense Boundaries

Use Suspense to stream content instead of blocking the entire page.

```tsx
function Page() {
  return (
    <div>
      <Header />
      <Suspense fallback={<Skeleton />}>
        <DataDisplay /> {/* Only this component waits for data */}
      </Suspense>
      <Footer />
    </div>
  );
}

async function DataDisplay() {
  const data = await fetchData();
  return <div>{data.content}</div>;
}
```

---

## 2. Bundle Size Optimization (CRITICAL)

### Avoid Barrel File Imports

Import directly from source files to avoid loading unused modules.

**Incorrect:**

```tsx
import { Check, X } from 'lucide-react'; // Loads 1,583 modules
```

**Correct:**

```tsx
import Check from 'lucide-react/dist/esm/icons/check';
import X from 'lucide-react/dist/esm/icons/x'; // Loads 2 modules
```

**Alternative:** Use `optimizePackageImports` in next.config.js for Next.js 13.5+

### Dynamic Imports for Heavy Components

```tsx
import dynamic from 'next/dynamic';

const MonacoEditor = dynamic(
  () => import('./monaco-editor').then((m) => m.MonacoEditor),
  { ssr: false }
);
```

---

## 3. Server-Side Performance (HIGH)

### Parallel Data Fetching with Component Composition

React Server Components execute sequentially. Restructure with composition to parallelize.

**Incorrect:** Sidebar waits for Page's fetch

```tsx
export default async function Page() {
  const header = await fetchHeader(); // Blocks Sidebar's fetch
  return (
    <div>
      <div>{header}</div>
      <Sidebar />
    </div>
  );
}

async function Sidebar() {
  const items = await fetchSidebarItems(); // Starts after Page finishes
  return <nav>{items.map(renderItem)}</nav>;
}
```

**Correct:** Both fetch simultaneously

```tsx
async function Header() {
  const data = await fetchHeader();
  return <div>{data}</div>;
}

async function Sidebar() {
  const items = await fetchSidebarItems();
  return <nav>{items.map(renderItem)}</nav>;
}

export default function Page() {
  return (
    <div>
      <Header /> {/* Fetches in parallel */}
      <Sidebar /> {/* Fetches in parallel */}
    </div>
  );
}
```

### Per-Request Deduplication with React.cache()

```typescript
import { cache } from 'react';

export const getCurrentUser = cache(async () => {
  const session = await auth();
  if (!session?.user?.id) return null;
  return await db.user.findUnique({ where: { id: session.user.id } });
});
```

**Note:** In Next.js, `fetch` is automatically deduplicated. Use `React.cache()` for database queries and other async work.

### Minimize Serialization at RSC Boundaries

Only pass fields the client actually uses.

**Incorrect:** Serializes all 50 fields

```tsx
async function Page() {
  const user = await fetchUser(); // 50 fields
  return <Profile user={user} />;
}

('use client');
function Profile({ user }: { user: User }) {
  return <div>{user.name}</div>; // Uses 1 field
}
```

**Correct:** Serializes only 1 field

```tsx
async function Page() {
  const user = await fetchUser();
  return <Profile name={user.name} />;
}

('use client');
function Profile({ name }: { name: string }) {
  return <div>{name}</div>;
}
```

---

## 4. Re-render Optimization (MEDIUM)

### Use Functional setState Updates

**Incorrect:** Requires state as dependency, risks stale closures

```tsx
const addItem = useCallback(
  (item: Item) => {
    setItems([...items, item]);
  },
  [items]
);
```

**Correct:** Stable callback, no stale closures

```tsx
const addItem = useCallback((item: Item) => {
  setItems((curr) => [...curr, item]);
}, []); // No dependencies needed
```

### Use Lazy State Initialization

**Incorrect:** Runs on every render

```tsx
const [settings, setSettings] = useState(
  JSON.parse(localStorage.getItem('settings') || '{}')
);
```

**Correct:** Runs only once

```tsx
const [settings, setSettings] = useState(() => {
  const stored = localStorage.getItem('settings');
  return stored ? JSON.parse(stored) : {};
});
```

### Narrow Effect Dependencies

**Incorrect:** Re-runs on any user field change

```tsx
useEffect(() => {
  console.log(user.id);
}, [user]);
```

**Correct:** Re-runs only when id changes

```tsx
useEffect(() => {
  console.log(user.id);
}, [user.id]);
```

### Subscribe to Derived State

**Incorrect:** Re-renders on every pixel change

```tsx
function Sidebar() {
  const width = useWindowWidth();
  const isMobile = width < 768;
  return <nav className={isMobile ? 'mobile' : 'desktop'} />;
}
```

**Correct:** Re-renders only when boolean changes

```tsx
function Sidebar() {
  const isMobile = useMediaQuery('(max-width: 767px)');
  return <nav className={isMobile ? 'mobile' : 'desktop'} />;
}
```

---

## 5. JavaScript Performance (LOW-MEDIUM)

### Build Index Maps for Repeated Lookups

**Incorrect:** O(n) per lookup

```typescript
function processOrders(orders: Order[], users: User[]) {
  return orders.map((order) => ({
    ...order,
    user: users.find((u) => u.id === order.userId),
  }));
}
```

**Correct:** O(1) per lookup

```typescript
function processOrders(orders: Order[], users: User[]) {
  const userById = new Map(users.map((u) => [u.id, u]));
  return orders.map((order) => ({
    ...order,
    user: userById.get(order.userId),
  }));
}
```

### Use toSorted() for Immutability

**Incorrect:** Mutates original array

```typescript
const sorted = useMemo(
  () => users.sort((a, b) => a.name.localeCompare(b.name)),
  [users]
);
```

**Correct:** Creates new array

```typescript
const sorted = useMemo(
  () => users.toSorted((a, b) => a.name.localeCompare(b.name)),
  [users]
);
```

### Combine Multiple Array Iterations

**Incorrect:** 3 iterations

```typescript
const admins = users.filter((u) => u.isAdmin);
const testers = users.filter((u) => u.isTester);
const inactive = users.filter((u) => !u.isActive);
```

**Correct:** 1 iteration

```typescript
const admins: User[] = [];
const testers: User[] = [];
const inactive: User[] = [];

for (const user of users) {
  if (user.isAdmin) admins.push(user);
  if (user.isTester) testers.push(user);
  if (!user.isActive) inactive.push(user);
}
```

---

## Priority Quick Reference

| Priority | Category                 | Impact                       |
| -------- | ------------------------ | ---------------------------- |
| 1        | Eliminating Waterfalls   | CRITICAL (2-10× improvement) |
| 2        | Bundle Size Optimization | CRITICAL (affects TTI, LCP)  |
| 3        | Server-Side Performance  | HIGH                         |
| 4        | Re-render Optimization   | MEDIUM                       |
| 5        | JavaScript Performance   | LOW-MEDIUM                   |

---

## References

- [React Documentation](https://react.dev)
- [Next.js Documentation](https://nextjs.org)
- [Vercel Blog: Optimized Package Imports](https://vercel.com/blog/how-we-optimized-package-imports-in-next-js)

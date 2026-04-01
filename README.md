# clinical audit platform

Building an open-source, modular clinical audit platform. Currently just a messy MVP but it works well enough to demo. The idea is to make formatting audits easy with autocompletes and avoid manual word docs and expensive services to build questionnaires for you.

### stack
- next.js (app router)
- tailwind + shadcn/ui
- prisma + sqlite
- lucide icons

### local dev

clone this, then:

```bash
npm install
npx prisma db push
npm run dev
```

go to `localhost:3000` to mess around with the builder.

-- daksh-4

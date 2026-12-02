export interface Product {
  name: string;
  url: string;
  urlLabel: string;
  status: string;
  summary: string;
  tags: string[];
}

export const PRODUCTS: Product[] = [
  {
    name: "Stenonite",
    url: "https://stenonite.zaidsiddiqui.dev",
    urlLabel: "stenonite.zaidsiddiqui.dev",
    status: "Alpha",
    summary:
      "3D geological modeling in a browser tab. Import drill hole tables, check them, and build a model of the project without a desktop licence or a workstation.",
    tags: ["Geology", "3D modeling", "Next.js", "Python", "Postgres"],
  },
  {
    name: "Antymo",
    url: "https://antymo.com",
    urlLabel: "antymo.com",
    status: "Beta",
    summary:
      "Deal tracking for independent creator managers. Every brand deal, payment, deadline and commission in one pipeline, so no invoice goes unchased.",
    tags: ["Creator CRM", "Deal pipeline", "Payment tracking", "SaaS"],
  },
];

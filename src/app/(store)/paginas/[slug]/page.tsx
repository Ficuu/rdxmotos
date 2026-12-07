import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";
import { Breadcrumb } from "@/components/store/breadcrumb";
import { db } from "@/lib/db";
import { Markdown, markdownToText } from "@/lib/markdown";
import { isSlug } from "@/lib/validation/params";

type Params = Promise<{ slug: string }>;

const getPage = cache(async (slug: string) =>
  isSlug(slug) ? db().page.findFirst({ where: { slug, published: true }, select: { slug: true, title: true, content: true, updatedAt: true } }) : null,
);

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const page = await getPage((await params).slug);
  if (!page) return {};
  return { title: page.title, description: markdownToText(page.content), alternates: { canonical: `/paginas/${page.slug}` } };
}

export default async function ContentPage({ params }: { params: Params }) {
  const page = await getPage((await params).slug);
  if (!page) notFound();
  return (
    <div className="container narrow-page">
      <Breadcrumb items={[{ label: page.title }]} />
      <h1>{page.title}</h1>
      <Markdown source={page.content} className="prose" />
    </div>
  );
}

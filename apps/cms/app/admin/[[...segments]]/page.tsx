import { redirect } from 'next/navigation';
import StaffLogin from '../../../studio/StaffLogin';
import config from '@payload-config';
import { RootPage, generatePageMetadata } from '@payloadcms/next/views';
import { importMap } from '../importMap';
type Args = {
  params: Promise<{ segments: string[] }>;
  searchParams: Promise<Record<string, string | string[]>>;
};
export const generateMetadata = ({ params, searchParams }: Args) =>
  generatePageMetadata({ config, params, searchParams });
export default async function Page({ params, searchParams }: Args) {
  if ((await params).segments?.join('/') === 'login') {
    // This login always opens the dashboard. Discard stale or nested return URLs.
    if ((await searchParams).redirect !== undefined) redirect('/admin/login');
    return <StaffLogin />;
  }
  return RootPage({ config, params, searchParams, importMap });
}

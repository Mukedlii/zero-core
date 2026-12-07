import type { MetadataRoute } from 'next';
export default function robots():MetadataRoute.Robots {
 const base=(process.env.APP_URL||'https://zero-core-nine.vercel.app').replace(/\/$/,'');
 return {rules:{userAgent:'*',allow:['/','/marketplace','/p/','/resources/'],disallow:['/api/','/admin']},sitemap:base+'/sitemap.xml'};
}
export type ResearchEvidence = {
  title: string;
  url: string;
  snippet: string;
  source: string;
  query: string;
  publishedAt?: string;
  signal?: { points?: number; comments?: number; stars?: number };
};

export type SourceStatus = {
  source: string;
  enabled: boolean;
  ok: boolean;
  results: number;
  error?: string;
};

const timeout = (ms = 18_000) => AbortSignal.timeout(ms);
const clean = (value: unknown, max = 900) => typeof value === 'string' ? value.replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max) : '';
const queryUrl = (base: string, query: string) => base + encodeURIComponent(query);

async function tavily(query: string): Promise<ResearchEvidence[]> {
  const key = process.env.TAVILY_API_KEY;
  if (!key) return [];
  const response = await fetch('https://api.tavily.com/search', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ api_key: key, query, search_depth: 'advanced', max_results: 5, include_answer: false }),
    signal: timeout(),
  });
  if (!response.ok) throw new Error('HTTP ' + response.status);
  const data = await response.json() as { results?: { title?: string; url?: string; content?: string; published_date?: string }[] };
  return (data.results ?? []).map((r) => ({ title: clean(r.title, 220) || 'Untitled', url: clean(r.url, 1000), snippet: clean(r.content), source: 'Tavily', query, publishedAt: r.published_date }));
}

async function brave(query: string): Promise<ResearchEvidence[]> {
  const key = process.env.BRAVE_SEARCH_API_KEY;
  if (!key) return [];
  const response = await fetch('https://api.search.brave.com/res/v1/web/search?q=' + encodeURIComponent(query) + '&count=5', {
    headers: { 'X-Subscription-Token': key, Accept: 'application/json' }, signal: timeout(),
  });
  if (!response.ok) throw new Error('HTTP ' + response.status);
  const data = await response.json() as { web?: { results?: { title?: string; url?: string; description?: string; age?: string }[] } };
  return (data.web?.results ?? []).map((r) => ({ title: clean(r.title, 220) || 'Untitled', url: clean(r.url, 1000), snippet: clean(r.description), source: 'Brave Search', query, publishedAt: r.age }));
}

async function serper(query: string): Promise<ResearchEvidence[]> {
  const key = process.env.SERPER_API_KEY;
  if (!key) return [];
  const response = await fetch('https://google.serper.dev/search', {
    method: 'POST', headers: { 'X-API-KEY': key, 'content-type': 'application/json' },
    body: JSON.stringify({ q: query, num: 5 }), signal: timeout(),
  });
  if (!response.ok) throw new Error('HTTP ' + response.status);
  const data = await response.json() as { organic?: { title?: string; link?: string; snippet?: string; date?: string }[] };
  return (data.organic ?? []).map((r) => ({ title: clean(r.title, 220) || 'Untitled', url: clean(r.link, 1000), snippet: clean(r.snippet), source: 'Google via Serper', query, publishedAt: r.date }));
}

async function exa(query: string): Promise<ResearchEvidence[]> {
  const key = process.env.EXA_API_KEY;
  if (!key) return [];
  const response = await fetch('https://api.exa.ai/search', {
    method: 'POST', headers: { 'x-api-key': key, 'content-type': 'application/json' },
    body: JSON.stringify({ query, type: 'auto', numResults: 5, contents: { text: { maxCharacters: 900 } } }), signal: timeout(),
  });
  if (!response.ok) throw new Error('HTTP ' + response.status);
  const data = await response.json() as { results?: { title?: string; url?: string; text?: string; publishedDate?: string }[] };
  return (data.results ?? []).map((r) => ({ title: clean(r.title, 220) || 'Untitled', url: clean(r.url, 1000), snippet: clean(r.text), source: 'Exa', query, publishedAt: r.publishedDate }));
}

async function hackerNews(query: string): Promise<ResearchEvidence[]> {
  const response = await fetch(queryUrl('https://hn.algolia.com/api/v1/search?tags=story&hitsPerPage=5&query=', query), { signal: timeout() });
  if (!response.ok) throw new Error('HTTP ' + response.status);
  const data = await response.json() as { hits?: { title?: string; url?: string; story_url?: string; story_text?: string; points?: number; num_comments?: number; created_at?: string; objectID?: string }[] };
  return (data.hits ?? []).map((r) => ({
    title: clean(r.title, 220) || 'Hacker News discussion',
    url: clean(r.url || r.story_url || (r.objectID ? 'https://news.ycombinator.com/item?id=' + r.objectID : ''), 1000),
    snippet: clean(r.story_text) || 'Community discussion. Open the source to inspect the full context.',
    source: 'Hacker News', query, publishedAt: r.created_at,
    signal: { points: r.points, comments: r.num_comments },
  }));
}

async function stackExchange(query: string): Promise<ResearchEvidence[]> {
  const sites = ['stackoverflow', 'webapps', 'freelancing', 'workplace'];
  const batches = await Promise.all(sites.map(async (site) => {
    const search = async (term: string) => {
      const params = new URLSearchParams({
        order: 'desc', sort: 'relevance', q: term, site, pagesize: '4', filter: 'withbody',
      });
      const response = await fetch('https://api.stackexchange.com/2.3/search/advanced?' + params.toString(), {
        headers: { Accept: 'application/json' }, signal: timeout(),
      });
      if (!response.ok) throw new Error('HTTP ' + response.status + ' (' + site + ')');
      return await response.json() as { items?: { title?: string; link?: string; body?: string; score?: number; answer_count?: number; creation_date?: number }[] };
    };
    let data = await search(query);
    let usedQuery = query;
    if (!data.items?.length) {
      usedQuery = query.split(/\s+/).slice(0, 2).join(' ');
      if (usedQuery && usedQuery !== query) data = await search(usedQuery);
    }
    return (data.items ?? []).map((r) => ({
      title: clean(r.title, 220) || 'Stack Exchange question',
      url: clean(r.link, 1000),
      snippet: clean(r.body).slice(0, 900) || 'Community question; open the source for the full context.',
      source: 'Stack Exchange (' + site + ')', query: usedQuery === query ? query : query + ' [broad match: ' + usedQuery + ']',
      publishedAt: r.creation_date ? new Date(r.creation_date * 1000).toISOString() : undefined,
      signal: { points: r.score, comments: r.answer_count },
    }));
  }));
  return batches.flat();
}

async function github(query: string): Promise<ResearchEvidence[]> {
  const key = process.env.GITHUB_RESEARCH_TOKEN;
  if (!key) return [];
  const response = await fetch('https://api.github.com/search/repositories?q=' + encodeURIComponent(query) + '&sort=stars&order=desc&per_page=5', {
    headers: { Accept: 'application/vnd.github+json', Authorization: 'Bearer ' + key, 'X-GitHub-Api-Version': '2022-11-28' }, signal: timeout(),
  });
  if (!response.ok) throw new Error('HTTP ' + response.status);
  const data = await response.json() as { items?: { full_name?: string; html_url?: string; description?: string; stargazers_count?: number; open_issues_count?: number; updated_at?: string }[] };
  return (data.items ?? []).map((r) => ({
    title: clean(r.full_name, 220) || 'GitHub repository',
    url: clean(r.html_url, 1000), snippet: clean(r.description) || 'Open-source project; inspect activity and issues for unmet needs.',
    source: 'GitHub', query, publishedAt: r.updated_at, signal: { stars: r.stargazers_count, comments: r.open_issues_count },
  }));
}

type Provider = { name: string; enabled: boolean; run: (query: string) => Promise<ResearchEvidence[]> };
export async function collectResearch(query: string) {
  const providers: Provider[] = [
    { name: 'Tavily', enabled: !!process.env.TAVILY_API_KEY, run: tavily },
    { name: 'Brave Search', enabled: !!process.env.BRAVE_SEARCH_API_KEY, run: brave },
    { name: 'Serper', enabled: !!process.env.SERPER_API_KEY, run: serper },
    { name: 'Exa', enabled: !!process.env.EXA_API_KEY, run: exa },
    { name: 'Hacker News', enabled: true, run: hackerNews },
    { name: 'Stack Exchange', enabled: true, run: stackExchange },
    { name: 'GitHub', enabled: !!process.env.GITHUB_RESEARCH_TOKEN, run: github },
  ];
  const settled = await Promise.all(providers.map(async (provider) => {
    if (!provider.enabled) return { status: { source: provider.name, enabled: false, ok: false, results: 0 } as SourceStatus, evidence: [] as ResearchEvidence[] };
    try {
      const evidence = await provider.run(query);
      return { status: { source: provider.name, enabled: true, ok: true, results: evidence.length } as SourceStatus, evidence };
    } catch (error) {
      return { status: { source: provider.name, enabled: true, ok: false, results: 0, error: error instanceof Error ? error.message : 'Provider error' } as SourceStatus, evidence: [] as ResearchEvidence[] };
    }
  }));
  const seen = new Set<string>();
  const evidence = settled.flatMap((item) => item.evidence).filter((item) => {
    if (!item.url || !/^https?:\/\//i.test(item.url)) return false;
    const key = item.url.toLowerCase().replace(/\/$/, '').split('?')[0];
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  return { evidence, sources: settled.map((item) => item.status) };
}

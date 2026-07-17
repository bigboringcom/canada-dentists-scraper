import { CheerioCrawler, log } from 'crawlee';
import { Actor } from 'apify';

await Actor.init();

const input = await Actor.getInput() || {};
const maxItems = input.maxItems || 500;
const maxRunTimeMinutes = input.maxRunTimeMinutes || 5;

const START_URLS = [
    'https://www.n49.com/search/dentist/1/toronto-on',
    'https://www.n49.com/search/dentist/1/vancouver-bc',
    'https://www.n49.com/search/dentist/1/calgary-ab',
    'https://www.n49.com/search/dentist/1/montreal-qc',
    'https://www.n49.com/search/dentist/1/ottawa-on',
    'https://www.n49.com/search/dentist/1/edmonton-ab',
    'https://www.n49.com/search/dentist/1/winnipeg-mb',
];

const NOISE = ['login', 'register', 'add business', 'claim', 'write a review', 'be first', 'load more', 'home', 'privacy', 'terms'];
let totalItems = 0;

const proxyConfiguration = await Actor.createProxyConfiguration({ useApifyProxy: true, apifyProxyGroups: ['RESIDENTIAL'] });

const crawler = new CheerioCrawler({
    proxyConfiguration,
    maxRequestRetries: 3,
    maxConcurrency: 2,
    async requestHandler({ $, request, enqueueLinks }) {
        if (totalItems >= maxItems) return;

        const isDetailPage = request.userData.type === 'detail' || request.url.includes('/biz/');

        if (isDetailPage) {
            log.info(`Detail: ${request.url}`);
            let name = $('h1, h2, h3').first().text().trim();
            if (!name || name.length < 3) name = $('title').text().replace(/\s*[-|].*$/, '').trim();
            if (!name || name.length < 3) return;

            let phone = '';
            $('a[href^="tel:"]').each((_, el) => {
                const p = ($(el).attr('href') || '').replace('tel:', '').replace('+1', '').trim();
                if (p.replace(/\D/g, '').length >= 7) { phone = p; return false; }
            });

            let address = '';
            const bodyText = $('body').text();
            const addrMatch = bodyText.match(/(\d+[^,]+,\s*[A-Za-z\s]+,\s*(?:ON|BC|AB|QC|MB|SK|NS|NB|NL|PE|NT|YT|NU)[\s,]*[A-Z]\d[A-Z]\s?\d[A-Z]\d)/i);
            if (addrMatch) address = addrMatch[1].trim();
            if (!address) {
                const simpler = bodyText.match(/(\d+[^,]+,\s*[A-Za-z\s]+,\s*(?:ON|BC|AB|QC|MB|SK|NS|NB|NL|PE|NT|YT|NU))/i);
                if (simpler) address = simpler[1].trim();
            }

            let website = '';
            $('a[href^="http"]').each((_, el) => {
                const href = $(el).attr('href') || '';
                if (!href.includes('n49.com') && !href.includes('facebook.com') && !href.includes('google.com') && !href.includes('twitter.com') && !href.includes('op.io')) {
                    website = href; return false;
                }
            });

            let category = '';
            $('a[href*="/search/"]').each((_, el) => { const t = $(el).text().trim(); if (t.length > 2 && t.length < 40 && !NOISE.some(n => t.toLowerCase().includes(n))) { category = t; return false; } });

            await Actor.pushData([{ name, phone: phone || 'Not Found', address: address || request.userData.address || 'Not Found', website: website || 'Not Found', category: category || 'Dentist', sourceUrl: request.url }]);
            totalItems++;
            log.info(`✅ ${name} | ${phone || 'no phone'}`);
            return;
        }

        // LISTING PAGE — N49 shows businesses directly on search results
        log.info(`Listing: ${request.url}`);
        let extracted = 0;

        // N49 shows all data on the listing page itself (name, phone, address in cards)
        const phoneLinks = $('a[href^="tel:"]').toArray();
        for (const el of phoneLinks) {
            if (totalItems + extracted >= maxItems) break;
            const phoneLink = $(el);
            const phone = (phoneLink.attr('href') || '').replace('tel:', '').replace('+1', '').trim();
            if (phone.replace(/\D/g, '').length < 7) continue;

            // Find the parent card
            const card = phoneLink.closest('div, li, article, section').first();
            if (!card.length) continue;

            // Name from h3/h4 link
            let name = card.find('h3 a, h4 a, h2 a').first().text().trim();
            if (!name) name = card.find('a[href*="/biz/"]').first().text().trim();
            if (!name || name.length < 3) continue;
            name = name.replace(/Canadian flag$/i, '').trim();
            if (NOISE.some(n => name.toLowerCase().includes(n))) continue;

            // Address from text
            const cardText = card.text();
            let address = '';
            const addrMatch = cardText.match(/(\d+[^,]+,\s*[A-Za-z\s]+,\s*(?:ON|BC|AB|QC|MB|SK|NS|NB|NL|PE|NT|YT|NU)(?:[\s,]*[A-Z]\d[A-Z]\s?\d[A-Z]\d)?)/i);
            if (addrMatch) address = addrMatch[1].trim();

            // Category
            let category = 'Dentist';
            const catMatch = cardText.match(/(?:Dentists?|Orthodontists?|Cosmetic Dentistry|Dentures|Holistic Medicine)/i);
            if (catMatch) category = catMatch[0];

            await Actor.pushData([{ name, phone, address: address || 'Not Found', website: 'Not Found', category, sourceUrl: request.url }]);
            extracted++;
        }

        totalItems += extracted;
        log.info(`✅ Extracted ${extracted} from listing page ${request.url} (total: ${totalItems})`);

        // Pagination
        if (totalItems < maxItems) {
            const nextPage = $('a:contains("Load more"), a[rel="next"]').first().attr('href');
            if (nextPage) {
                const fullUrl = nextPage.startsWith('http') ? nextPage : `https://www.n49.com${nextPage}`;
                await crawler.addRequests([{ url: fullUrl }]);
            }
            // Also try incrementing page number in URL
            const pageMatch = request.url.match(/\/search\/([^/]+)\/(\d+)\//);
            if (pageMatch) {
                const nextPageNum = parseInt(pageMatch[2], 10) + 1;
                if (nextPageNum <= 20) {
                    const nextUrl = request.url.replace(`/${pageMatch[2]}/`, `/${nextPageNum}/`);
                    await crawler.addRequests([{ url: nextUrl }]);
                }
            }
        }
    },
});

setTimeout(() => { log.warning(`Max run time ${maxRunTimeMinutes}m reached.`); crawler.teardown(); }, maxRunTimeMinutes * 60 * 1000);
log.info('Starting Canada Dentists Scraper (n49.com)...');
await crawler.run(START_URLS);
log.info(`🎉 Done. Total: ${totalItems}`);
await Actor.exit();

import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { CallToolRequestSchema, ErrorCode, ListToolsRequestSchema, McpError, } from '@modelcontextprotocol/sdk/types.js';
import puppeteer from 'puppeteer';
import * as cheerio from 'cheerio';
const server = new Server({
    name: 'tga-regulation-mcp',
    version: '1.0.0',
});
server.setRequestHandler(ListToolsRequestSchema, async () => {
    return {
        tools: [
            {
                name: 'search_artg',
                description: 'Search Australian Register of Therapeutic Goods',
                inputSchema: {
                    type: 'object',
                    properties: {
                        query: { type: 'string' }
                    },
                    required: ['query']
                }
            },
            {
                name: 'get_adverse_events',
                description: 'Retrieve adverse event notifications for a drug',
                inputSchema: {
                    type: 'object',
                    properties: {
                        drugName: { type: 'string' }
                    },
                    required: ['drugName']
                }
            },
            {
                name: 'get_gmp_guidance',
                description: 'Get GMP guidance documents',
                inputSchema: {
                    type: 'object',
                    properties: {
                        topic: { type: 'string' }
                    },
                    required: ['topic']
                }
            }
        ]
    };
});
server.setRequestHandler(CallToolRequestSchema, async (request) => {
    const { name, arguments: args } = request.params;
    try {
        switch (name) {
            case 'search_artg':
                if (!args || typeof args.query !== 'string')
                    throw new McpError(ErrorCode.InvalidParams, 'query is required');
                return await searchARTG(args.query);
            case 'get_adverse_events':
                if (!args || typeof args.drugName !== 'string')
                    throw new McpError(ErrorCode.InvalidParams, 'drugName is required');
                return await getAdverseEvents(args.drugName);
            case 'get_gmp_guidance':
                if (!args || typeof args.topic !== 'string')
                    throw new McpError(ErrorCode.InvalidParams, 'topic is required');
                return await getGMPGuidance(args.topic);
            default:
                throw new McpError(ErrorCode.MethodNotFound, `Unknown tool: ${name}`);
        }
    }
    catch (error) {
        if (error instanceof McpError)
            throw error;
        throw new McpError(ErrorCode.InternalError, `Tool error: ${error}`);
    }
});
async function searchARTG(query) {
    const browser = await puppeteer.launch({
        headless: true,
        args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage', '--disable-accelerated-2d-canvas', '--no-first-run', '--no-zygote', '--single-process', '--disable-gpu', '--disable-http2']
    });
    try {
        const page = await browser.newPage();
        await page.setUserAgent('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36');
        await page.goto('https://www.tga.gov.au/resources/australian-register-therapeutic-goods-artg', { timeout: 60000 });
        await page.waitForSelector('input[name="keywords"]', { timeout: 10000 });
        await page.type('input[name="keywords"]', query);
        await page.waitForSelector('input[type="submit"]', { timeout: 10000 });
        try {
            await page.click('input[type="submit"]');
            await page.waitForNavigation({ timeout: 10000 });
        }
        catch (e) {
            await page.evaluate(() => {
                const btn = document.querySelector('input[type="submit"]');
                if (btn)
                    btn.click();
            });
            await page.waitForNavigation({ timeout: 10000 });
        }
        const content = await page.content();
        const $ = cheerio.load(content);
        const results = $('.search-results, .results, main').text() || $('body').text();
        return { content: [{ type: 'text', text: JSON.stringify({ results: results.substring(0, 1000) }) }] };
    }
    catch (error) {
        throw new McpError(ErrorCode.InternalError, `Search ARTG failed: ${error}`);
    }
    finally {
        await browser.close();
    }
}
async function getAdverseEvents(drugName) {
    const browser = await puppeteer.launch({
        headless: true,
        args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage', '--disable-accelerated-2d-canvas', '--no-first-run', '--no-zygote', '--single-process', '--disable-gpu', '--disable-http2']
    });
    try {
        const page = await browser.newPage();
        await page.setUserAgent('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36');
        await page.goto('https://daen.tga.gov.au/medicines-search/', { timeout: 60000 });
        await page.waitForSelector('#reportContainer iframe', { timeout: 10000 });
        const frame = page.frames().find(f => f.url().includes('powerbi.com'));
        if (frame) {
            await frame.waitForSelector('input', { timeout: 10000 });
            await frame.type('input', drugName);
            await frame.click('button[type="submit"]');
            await page.waitForTimeout(5000);
        }
        const content = await page.content();
        const $ = cheerio.load(content);
        const events = $('#reportContainer').text() || $('body').text();
        return { content: [{ type: 'text', text: JSON.stringify({ events: events.substring(0, 1000) }) }] };
    }
    catch (error) {
        throw new McpError(ErrorCode.InternalError, `Get adverse events failed: ${error}`);
    }
    finally {
        await browser.close();
    }
}
async function getGMPGuidance(topic) {
    const browser = await puppeteer.launch({
        headless: true,
        args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage', '--disable-accelerated-2d-canvas', '--no-first-run', '--no-zygote', '--single-process', '--disable-gpu', '--disable-http2']
    });
    try {
        const page = await browser.newPage();
        await page.setUserAgent('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36');
        await page.goto('https://www.tga.gov.au/how-we-regulate/manufacturing/manufacture-medicine/good-manufacturing-practice-gmp', { timeout: 60000 });
        await page.waitForSelector('input[name="keys"]', { timeout: 10000 });
        await page.type('input[name="keys"]', topic);
        await page.click('input[type="submit"]');
        await page.waitForNavigation({ timeout: 10000 });
        const content = await page.content();
        const $ = cheerio.load(content);
        const guidance = $('a[href*=".pdf"]').map((i, el) => ({
            title: $(el).text(),
            link: $(el).attr('href')
        })).get();
        return { content: [{ type: 'text', text: JSON.stringify({ guidance }) }] };
    }
    catch (error) {
        throw new McpError(ErrorCode.InternalError, `Get GMP guidance failed: ${error}`);
    }
    finally {
        await browser.close();
    }
}
async function main() {
    const transport = new StdioServerTransport();
    await server.connect(transport);
    console.error('TGA MCP server running on stdio');
}
main();

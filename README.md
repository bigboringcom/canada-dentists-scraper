# Canada Dentists & Dental Clinics Scraper

## What does this scraper do?

Extracts Canadian dental clinics with phone numbers, addresses across Toronto, Vancouver, Calgary, Montreal, Ottawa and more from n49.com.

## Why use this scraper?

- **18,000+ dentists** listed on n49.com with phone numbers in tel: links
- Covers major Canadian cities: Toronto, Vancouver, Calgary, Montreal, Ottawa, Edmonton, Winnipeg
- Extracts name, phone, address, website, and category
- Pay-per-result pricing — only pay for data you receive

## Input

| Parameter | Type | Description | Default |
|-----------|------|-------------|---------|
| maxItems | integer | Maximum number of results | 500 |
| maxRunTimeMinutes | integer | Kill switch timeout in minutes | 5 |

## Output

Each result contains:
- `name` — Dental clinic or dentist name
- `phone` — Phone number
- `address` — Full address with province and postal code
- `website` — External website URL
- `category` — Business category (Dentist, Orthodontist, etc.)
- `sourceUrl` — URL where data was found

## Pricing

$0.005 per result (Pay Per Event).

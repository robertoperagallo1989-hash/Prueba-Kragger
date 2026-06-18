import xml.etree.ElementTree as ET
import requests
from bs4 import BeautifulSoup
from flask import Flask, jsonify, render_template, request
import time
from datetime import datetime

app = Flask(__name__)

# Simple in-memory cache for the parsed release notes
feed_cache = {
    "data": None,
    "last_fetched": 0
}
CACHE_TTL_SECONDS = 300  # 5 minutes

FEED_URL = "https://docs.cloud.google.com/feeds/bigquery-release-notes.xml"

def parse_release_notes(xml_content):
    root = ET.fromstring(xml_content)
    namespace = {"atom": "http://www.w3.org/2005/Atom"}
    
    entries = []
    
    for entry_el in root.findall("atom:entry", namespace):
        title_el = entry_el.find("atom:title", namespace)
        updated_el = entry_el.find("atom:updated", namespace)
        link_el = entry_el.find("atom:link[@rel='alternate']", namespace)
        if link_el is None:
            link_el = entry_el.find("atom:link", namespace)
        content_el = entry_el.find("atom:content", namespace)
        
        date_str = title_el.text if title_el is not None else ""
        updated_str = updated_el.text if updated_el is not None else ""
        link_url = link_el.attrib.get("href") if link_el is not None else ""
        content_html = content_el.text if content_el is not None else ""
        
        # Parse content HTML to split into individual items by type (h3 tags)
        soup = BeautifulSoup(content_html, "html.parser")
        h3s = soup.find_all("h3")
        
        # Format the date cleanly for sorting/display
        parsed_date = None
        if updated_str:
            try:
                # E.g. 2026-06-17T00:00:00-07:00 -> 2026-06-17
                parsed_date = datetime.fromisoformat(updated_str).strftime("%B %d, %Y")
            except Exception:
                parsed_date = date_str
        else:
            parsed_date = date_str
            
        if not h3s:
            entries.append({
                "date": parsed_date,
                "raw_date": updated_str,
                "link": link_url,
                "type": "General",
                "content": str(soup).strip(),
                "search_text": soup.get_text().lower()
            })
        else:
            for h3 in h3s:
                item_type = h3.get_text().strip()
                
                # Collect siblings until next h3
                sibling_parts = []
                sibling = h3.next_sibling
                while sibling and sibling.name != "h3":
                    if sibling.name:
                        # Ensure links open in new tab
                        for a in sibling.find_all("a") if hasattr(sibling, "find_all") else []:
                            a["target"] = "_blank"
                            a["rel"] = "noopener noreferrer"
                        sibling_parts.append(str(sibling))
                    elif isinstance(sibling, str) and sibling.strip():
                        sibling_parts.append(sibling.strip())
                    sibling = sibling.next_sibling
                
                content_snippet = "".join(sibling_parts).strip()
                soup_snippet = BeautifulSoup(content_snippet, "html.parser")
                
                entries.append({
                    "date": parsed_date,
                    "raw_date": updated_str,
                    "link": link_url,
                    "type": item_type,
                    "content": content_snippet,
                    "search_text": f"{item_type} {soup_snippet.get_text()}".lower()
                })
                
    return entries

def get_release_notes():
    now = time.time()
    if feed_cache["data"] and (now - feed_cache["last_fetched"] < CACHE_TTL_SECONDS):
        return feed_cache["data"]
        
    try:
        response = requests.get(FEED_URL, timeout=15)
        response.raise_for_status()
        parsed_entries = parse_release_notes(response.content)
        feed_cache["data"] = parsed_entries
        feed_cache["last_fetched"] = now
        return parsed_entries
    except Exception as e:
        print(f"Error fetching/parsing feed: {e}")
        # Return stale cache if available, else empty list
        return feed_cache["data"] or []

@app.route("/")
def index():
    return render_template("index.html")

@app.route("/api/releases")
def api_releases():
    refresh = request.args.get("refresh", "").lower() == "true"
    if refresh:
        feed_cache["last_fetched"] = 0
    releases = get_release_notes()
    
    # Optional filtering parameters
    release_type = request.args.get("type", "").strip().lower()
    query = request.args.get("q", "").strip().lower()
    
    filtered = releases
    if release_type:
        filtered = [r for r in filtered if r["type"].lower() == release_type]
    if query:
        filtered = [r for r in filtered if query in r["search_text"] or query in r["date"].lower()]
        
    return jsonify({
        "success": True,
        "count": len(filtered),
        "releases": filtered,
        "types": list(set(r["type"] for r in releases))
    })

if __name__ == "__main__":
    app.run(debug=True, port=5000)

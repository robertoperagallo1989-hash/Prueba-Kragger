// BigQuery Release Notes Dashboard Frontend Logic

document.addEventListener("DOMContentLoaded", () => {
    // State Variables
    let allReleases = [];
    let currentFilteredReleases = []; // Holds currently displayed releases for Copy/CSV utilities
    let activeFilter = "";
    let activeSearch = "";
    let sortOrder = "desc"; // "desc" (newest first) or "asc" (oldest first)

    // DOM Elements
    const timelineFeed = document.getElementById("timeline-feed");
    const loader = document.getElementById("loader");
    const emptyState = document.getElementById("empty-state");
    const searchInput = document.getElementById("search-input");
    const clearSearchBtn = document.getElementById("clear-search");
    const typeFilter = document.getElementById("type-filter");
    const sortBtn = document.getElementById("sort-btn");
    const exportBtn = document.getElementById("export-btn");
    const themeToggle = document.getElementById("theme-toggle");
    const resultsCount = document.getElementById("results-count");
    const refreshBtn = document.getElementById("refresh-btn");
    const refreshTime = document.getElementById("refresh-time");
    const resetFiltersBtn = document.getElementById("reset-filters");

    // Stats Counters
    const countTotal = document.getElementById("count-total");
    const countFeatures = document.getElementById("count-features");
    const countAnnouncements = document.getElementById("count-announcements");
    const countIssues = document.getElementById("count-issues");

    // Sidebar Short-cuts
    const shortcutItems = document.querySelectorAll(".shortcut-item");

    // Check localStorage for theme preference on load
    const storedTheme = localStorage.getItem("theme");
    if (storedTheme === "light") {
        document.body.classList.add("light-theme");
    }

    // Fetch releases from local Flask API
    async function fetchReleases(forceRefresh = false) {
        showLoader(true);
        try {
            const url = forceRefresh ? "/api/releases?refresh=true" : "/api/releases";
            const response = await fetch(url);
            if (!response.ok) throw new Error("Network response was not ok");
            
            const result = await response.json();
            if (result.success) {
                allReleases = result.releases;
                populateCategoryFilter(result.types);
                updateStats(allReleases);
                renderTimeline();
                
                // Update refresh timestamp
                const now = new Date();
                refreshTime.textContent = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
            }
        } catch (error) {
            console.error("Failed to fetch release notes:", error);
            timelineFeed.innerHTML = `<div class="empty-state"><h3>Failed to Load Data</h3><p>Could not connect to the release notes server. Please try again later.</p></div>`;
        } finally {
            showLoader(false);
        }
    }

    // Populate Category Dropdown
    function populateCategoryFilter(types) {
        typeFilter.innerHTML = '<option value="">All Categories</option>';
        types.sort().forEach(type => {
            const option = document.createElement("option");
            option.value = type.toLowerCase();
            option.textContent = type;
            typeFilter.appendChild(option);
        });
        typeFilter.value = activeFilter;
    }

    // Update Counter Widgets
    function updateStats(releases) {
        countTotal.textContent = releases.length;
        countFeatures.textContent = releases.filter(r => r.type.toLowerCase() === "feature").length;
        countAnnouncements.textContent = releases.filter(r => r.type.toLowerCase() === "announcement").length;
        countIssues.textContent = releases.filter(r => r.type.toLowerCase() === "issue").length;
    }

    // Show / Hide Loader
    function showLoader(show) {
        if (show) {
            loader.style.display = "flex";
            timelineFeed.style.opacity = "0.5";
            emptyState.classList.add("hidden");
        } else {
            loader.style.display = "none";
            timelineFeed.style.opacity = "1";
        }
    }

    // Render timeline cards based on filters and search queries
    function renderTimeline() {
        // 1. Filter data
        let filtered = allReleases.filter(item => {
            const matchesCategory = !activeFilter || item.type.toLowerCase() === activeFilter.toLowerCase();
            const matchesSearch = !activeSearch || 
                item.date.toLowerCase().includes(activeSearch.toLowerCase()) ||
                item.type.toLowerCase().includes(activeSearch.toLowerCase()) ||
                item.content.toLowerCase().includes(activeSearch.toLowerCase());
                
            return matchesCategory && matchesSearch;
        });

        // 2. Sort data
        filtered.sort((a, b) => {
            const dateA = a.raw_date ? new Date(a.raw_date) : new Date(a.date);
            const dateB = b.raw_date ? new Date(b.raw_date) : new Date(b.date);
            return sortOrder === "desc" ? dateB - dateA : dateA - dateB;
        });

        // Keep a copy of current filtered items for utility buttons
        currentFilteredReleases = filtered;

        // 3. Clear container
        timelineFeed.innerHTML = "";

        // 4. Update count label
        resultsCount.textContent = `Showing ${filtered.length} update${filtered.length === 1 ? "" : "s"}`;

        if (filtered.length === 0) {
            emptyState.classList.remove("hidden");
            return;
        }

        emptyState.classList.add("hidden");

        // 5. Append card elements
        filtered.forEach((item, index) => {
            const card = document.createElement("article");
            const normalizedType = item.type.toLowerCase();
            card.className = `release-card type-${normalizedType}`;
            card.style.animationDelay = `${Math.min(index * 0.05, 0.5)}s`;
            
            let badgeClass = "general-badge";
            if (["feature", "announcement", "issue", "deprecation"].includes(normalizedType)) {
                badgeClass = `${normalizedType}-badge`;
            }

            card.innerHTML = `
                <div class="card-header">
                    <div class="card-meta">
                        <span class="card-date">${item.date}</span>
                        <span class="badge ${badgeClass}">${item.type}</span>
                    </div>
                    <div class="card-controls">
                        <button class="copy-btn" title="Copy release note text" data-index="${index}">
                            <svg viewBox="0 0 24 24" width="16" height="16">
                                <path fill="currentColor" d="M16 1H4c-1.1 0-2 .9-2 2v14h2V3h12V1zm3 4H8c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h11c1.1 0 2-.9 2-2V7c0-1.1-.9-2-2-2zm0 16H8V7h11v14z"/>
                            </svg>
                        </button>
                        ${item.link ? `
                        <a href="${item.link}" target="_blank" rel="noopener noreferrer" class="card-link" title="View official release note">
                            <svg viewBox="0 0 24 24" width="16" height="16">
                                <path fill="currentColor" d="M19 19H5V5h7V3H5c-1.11 0-2 .9-2 2v14c0 1.1.89 2 2 2h14c1.1 0 2-.9 2-2v-7h-2v7zM14 3v2h3.59l-9.83 9.83 1.41 1.41L19 6.41V10h2V3h-7z"/>
                            </svg>
                        </a>` : ''}
                    </div>
                </div>
                <div class="card-body">
                    ${item.content}
                </div>
            `;
            timelineFeed.appendChild(card);
        });
    }

    // Set Active Shortcut State
    function updateShortcutHighlights() {
        shortcutItems.forEach(item => {
            const filterVal = item.getAttribute("data-filter");
            if (filterVal === activeFilter) {
                item.classList.add("active");
            } else {
                item.classList.remove("active");
            }
        });
    }

    // --- Event Listeners & Handlers ---

    // Search input handler
    searchInput.addEventListener("input", (e) => {
        activeSearch = e.target.value;
        clearSearchBtn.style.display = activeSearch ? "block" : "none";
        renderTimeline();
    });

    // Clear search
    clearSearchBtn.addEventListener("click", () => {
        searchInput.value = "";
        activeSearch = "";
        clearSearchBtn.style.display = "none";
        renderTimeline();
        searchInput.focus();
    });

    // Category selection dropdown
    typeFilter.addEventListener("change", (e) => {
        activeFilter = e.target.value;
        updateShortcutHighlights();
        renderTimeline();
    });

    // Sort toggle
    sortBtn.addEventListener("click", () => {
        sortOrder = sortOrder === "desc" ? "asc" : "desc";
        sortBtn.setAttribute("data-sort", sortOrder);
        sortBtn.querySelector("span").textContent = sortOrder === "desc" ? "Newest First" : "Oldest First";
        renderTimeline();
    });

    // Force refresh button
    refreshBtn.addEventListener("click", () => {
        const icon = refreshBtn.querySelector(".refresh-icon");
        icon.style.transform = "rotate(360deg)";
        fetchReleases(true);
        setTimeout(() => {
            icon.style.transform = "none";
        }, 600);
    });

    // Sidebar filter shortcut buttons
    shortcutItems.forEach(button => {
        button.addEventListener("click", () => {
            const selectedFilter = button.getAttribute("data-filter");
            activeFilter = activeFilter === selectedFilter ? "" : selectedFilter;
            typeFilter.value = activeFilter;
            updateShortcutHighlights();
            renderTimeline();
        });
    });

    // Reset filters empty state button
    resetFiltersBtn.addEventListener("click", () => {
        searchInput.value = "";
        activeSearch = "";
        activeFilter = "";
        typeFilter.value = "";
        clearSearchBtn.style.display = "none";
        updateShortcutHighlights();
        renderTimeline();
    });

    // Copy to clipboard handler (Event Delegation)
    timelineFeed.addEventListener("click", (e) => {
        const copyBtn = e.target.closest(".copy-btn");
        if (copyBtn) {
            const idx = parseInt(copyBtn.getAttribute("data-index"), 10);
            const item = currentFilteredReleases[idx];
            if (item) {
                // Extract plain text from HTML content
                const tempDiv = document.createElement("div");
                tempDiv.innerHTML = item.content;
                const plainText = tempDiv.textContent || tempDiv.innerText || "";
                
                const textToCopy = `BigQuery Release Note (${item.date}) - [${item.type}]\n\n${plainText.trim()}`;
                
                navigator.clipboard.writeText(textToCopy).then(() => {
                    copyBtn.classList.add("copied");
                    setTimeout(() => {
                        copyBtn.classList.remove("copied");
                    }, 1500);
                }).catch(err => {
                    console.error("Could not copy text: ", err);
                });
            }
        }
    });

    // Export to CSV handler
    exportBtn.addEventListener("click", () => {
        if (!currentFilteredReleases || currentFilteredReleases.length === 0) {
            alert("No data available to export.");
            return;
        }

        const headers = ["Date", "Type", "Content", "Link"];
        const rows = currentFilteredReleases.map(r => {
            const tempDiv = document.createElement("div");
            tempDiv.innerHTML = r.content;
            const plainText = (tempDiv.textContent || tempDiv.innerText || "").trim();
            
            // Format for CSV (double-quote and escape nested quotes)
            const escapedDate = r.date.replace(/"/g, '""');
            const escapedType = r.type.replace(/"/g, '""');
            const escapedContent = plainText.replace(/"/g, '""');
            const escapedLink = r.link.replace(/"/g, '""');

            return `"${escapedDate}","${escapedType}","${escapedContent}","${escapedLink}"`;
        });

        // Add UTF-8 BOM so Excel opens it with correct encoding
        const csvContent = "\ufeff" + [headers.join(","), ...rows].join("\n");
        const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.setAttribute("href", url);
        link.setAttribute("download", `bigquery_release_notes_${new Date().toISOString().split('T')[0]}.csv`);
        link.style.visibility = "hidden";
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    });

    // Theme Toggle Handler
    themeToggle.addEventListener("click", () => {
        document.body.classList.toggle("light-theme");
        const isLight = document.body.classList.contains("light-theme");
        localStorage.setItem("theme", isLight ? "light" : "dark");
    });

    // Initialize: Fetch data
    fetchReleases();
});

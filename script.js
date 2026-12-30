function scrollToContact() {
    document.getElementById("contact").scrollIntoView({
        behavior: "smooth"
    });
}

const contactForm = document.getElementById("contactForm");

if (contactForm) {
    contactForm.addEventListener("submit", async event => {
        event.preventDefault();
        const button = contactForm.querySelector('button[type="submit"]');
        const status = document.getElementById("statusMessage");
        if (button.disabled) return;
        const data = Object.fromEntries(new FormData(contactForm));
        if (!data.name.trim() || !data.email.trim() || !data.message.trim()) {
            status.style.color = "red";
            status.textContent = "Please fill all the fields.";
            return;
        }
        const original = button.textContent;
        button.disabled = true;
        button.setAttribute("aria-busy", "true");
        button.textContent = "Sending...";
        status.style.color = "white";
        status.textContent = "Sending your message...";
        try {
            const response = await fetch("/api/contact", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(data)
            });
            const result = await response.json();
            if (!response.ok || !result.success) throw new Error(result.message || "Failed to send message.");
            status.style.color = "lightgreen";
            status.textContent = result.message;
            contactForm.reset();
        } catch {
            status.style.color = "red";
            status.textContent = "Unable to send message. Please try again.";
        } finally {
            button.disabled = false;
            button.removeAttribute("aria-busy");
            button.textContent = original;
        }
    });
}

const sections = document.querySelectorAll("section");
const navLinks = document.querySelectorAll("nav ul li a");

window.addEventListener("scroll", () => {

    let current = "";

    sections.forEach(section => {

        const sectionTop = section.offsetTop - 120;

        if (window.scrollY >= sectionTop) {

            current = section.getAttribute("id");

        }

    });

    navLinks.forEach(link => {

        link.classList.remove("active");

        if (link.getAttribute("href") === "#" + current) {

            link.classList.add("active");

        }

    });

});

const revealElements = document.querySelectorAll(".card,.skill,.about-container,.contact-container");

revealElements.forEach(element => {

    element.style.opacity = "0";
    element.style.transform = "translateY(40px)";
    element.style.transition = "0.8s";

});

function reveal() {

    revealElements.forEach(element => {

        const windowHeight = window.innerHeight;
        const elementTop = element.getBoundingClientRect().top;

        if (elementTop < windowHeight - 120) {

            element.style.opacity = "1";
            element.style.transform = "translateY(0)";

        }

    });

}

reveal();

window.addEventListener("scroll", reveal);

const roles = [
    "Full Stack Web Developer",
    "Java Developer",
    "Data Science Enthusiast",
    "Machine Learning Learner"
];

let roleIndex = 0;
let charIndex = 0;

const roleHeading = document.querySelector(".text h2");

function typeRole() {

    if (!roleHeading) return;

    if (charIndex < roles[roleIndex].length) {

        roleHeading.textContent += roles[roleIndex].charAt(charIndex);

        charIndex++;

        setTimeout(typeRole, 100);

    } else {

        setTimeout(deleteRole, 1500);

    }

}

function deleteRole() {

    if (charIndex > 0) {

        roleHeading.textContent = roles[roleIndex].substring(0, charIndex - 1);

        charIndex--;

        setTimeout(deleteRole, 50);

    } else {

        roleIndex++;

        if (roleIndex >= roles.length) {
            roleIndex = 0;
        }

        setTimeout(typeRole, 300);

    }

}

if (roleHeading) {

    roleHeading.textContent = "";
    typeRole();

}

const topButton = document.createElement("button");

topButton.innerHTML = "↑";
topButton.id = "topBtn";

document.body.appendChild(topButton);

topButton.style.position = "fixed";
topButton.style.right = "20px";
topButton.style.bottom = "20px";
topButton.style.width = "50px";
topButton.style.height = "50px";
topButton.style.border = "none";
topButton.style.borderRadius = "50%";
topButton.style.cursor = "pointer";
topButton.style.display = "none";
topButton.style.background = "#38bdf8";
topButton.style.color = "white";
topButton.style.fontSize = "22px";
topButton.style.boxShadow = "0 5px 15px rgba(0,0,0,.3)";
topButton.style.zIndex = "999";

window.addEventListener("scroll", () => {

    if (window.scrollY > 400) {

        topButton.style.display = "block";

    } else {

        topButton.style.display = "none";

    }

});

topButton.onclick = () => {

    window.scrollTo({

        top: 0,
        behavior: "smooth"

    });

};

const footer = document.querySelector("footer p:last-child");

if (footer) {

    footer.innerHTML = `© ${new Date().getFullYear()} Manoj Shanigaram. All Rights Reserved.`;

}

console.log("Portfolio Loaded Successfully!");

// ================= LIVE CODING STATISTICS =================
(() => {
    const container = document.getElementById("codingStats");
    const refreshButton = document.getElementById("refreshCodingStats");
    const updatedLabel = document.getElementById("codingStatsUpdated");
    if (!container || !refreshButton) return;

    const number = value => {
        if (value === null || value === undefined || value === "") return "—";
        return typeof value === "number" ? value.toLocaleString() : String(value);
    };

    const setStat = (card, key, value, suffix = "") => {
        const node = card.querySelector('[data-stat="' + key + '"]');
        if (node) node.textContent = value === null || value === undefined ? "—" : number(value) + suffix;
    };

    async function loadCodingStats() {
        refreshButton.disabled = true;
        refreshButton.setAttribute("aria-busy", "true");
        refreshButton.innerHTML = '<i class="fas fa-rotate fa-spin" aria-hidden="true"></i> Updating…';
        container.setAttribute("aria-busy", "true");

        try {
            const response = await fetch("/api/coding-stats", {
                headers: { "Accept": "application/json" },
                cache: "no-store"
            });
            if (!response.ok) throw new Error("Unable to load coding statistics.");
            const result = await response.json();

            for (const platform of ["leetcode", "github", "codechef"]) {
                const card = container.querySelector('[data-platform="' + platform + '"]');
                const item = result.platforms && result.platforms[platform];
                if (!card || !item) continue;

                const status = card.querySelector("[data-status]");
                const link = card.querySelector("[data-profile-link]");
                if (!item.ok) {
                    status.textContent = item.error || "Stats are temporarily unavailable.";
                    status.classList.add("is-unavailable");
                    continue;
                }

                const data = item.data || {};
                status.textContent = "Live public profile data";
                status.classList.remove("is-unavailable");
                if (link && data.profileUrl) link.href = data.profileUrl;

                if (platform === "leetcode") {
                    setStat(card, "totalSolved", data.totalSolved);
                    setStat(card, "easySolved", data.easySolved);
                    setStat(card, "mediumSolved", data.mediumSolved);
                    setStat(card, "hardSolved", data.hardSolved);
                    setStat(card, "ranking", data.ranking);
                } else if (platform === "github") {
                    setStat(card, "publicRepos", data.publicRepos);
                    setStat(card, "followers", data.followers);
                    setStat(card, "stars", data.stars);
                } else {
                    setStat(card, "rating", data.rating);
                    setStat(card, "stars", data.stars);
                    setStat(card, "globalRank", data.globalRank);
                    setStat(card, "contestsParticipated", data.contestsParticipated);
                }
            }

            if (updatedLabel && result.updatedAt) {
                updatedLabel.textContent = "Last updated: " + new Date(result.updatedAt).toLocaleString();
            }
        } catch (error) {
            container.querySelectorAll("[data-status]").forEach(node => {
                if (node.textContent.includes("Loading")) {
                    node.textContent = error.message || "Unable to load stats. Please try again.";
                    node.classList.add("is-unavailable");
                }
            });
            if (updatedLabel) updatedLabel.textContent = "Could not refresh statistics. Please try again.";
        } finally {
            container.setAttribute("aria-busy", "false");
            refreshButton.disabled = false;
            refreshButton.removeAttribute("aria-busy");
            refreshButton.innerHTML = '<i class="fas fa-rotate" aria-hidden="true"></i> Refresh stats';
        }
    }

    refreshButton.addEventListener("click", loadCodingStats);
    loadCodingStats();
})();

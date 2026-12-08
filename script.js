
// ===================================================
// QUEUEEASE - MAIN JAVASCRIPT
// Connected to Node.js and Supabase
// ===================================================

document.addEventListener("DOMContentLoaded", function () {

    // 1. GET HTML ELEMENTS

    var loginTab = document.getElementById("loginTab");
    var registerTab = document.getElementById("registerTab");

    var loginForm = document.getElementById("loginForm");
    var registerForm = document.getElementById("registerForm");

    var authSection = document.getElementById("authSection");
    var adminLoginSection = document.getElementById("adminLoginSection");
    var tokenSection = document.getElementById("tokenSection");
    var dashboardSection = document.getElementById("dashboardSection");

    var message = document.getElementById("message");
    var adminMessage = document.getElementById("adminMessage");
    var dashMessage = document.getElementById("dashMessage");
    var alertBox = document.getElementById("alertBox");

    var nowServingText = document.getElementById("nowServing");
    var myTokenText = document.getElementById("myToken");
    var peopleAheadText = document.getElementById("peopleAhead");
    var tokensBeforeText = document.getElementById("tokensBefore");
    var visitsText = document.getElementById("visitCount");

    var getTokenBtn = document.getElementById("getTokenBtn");
    var cancelBtn = document.getElementById("cancelBtn");

    var adminNowServing = document.getElementById("adminNowServing");
    var waitingCountText = document.getElementById("waitingCount");
    var waitingList = document.getElementById("waitingList");

    var callNextBtn = document.getElementById("callNextBtn");
    var completeBtn = document.getElementById("completeBtn");

    var refreshTimer = null;
    var userRefreshRunning = false;
    var adminRefreshRunning = false;

    // 2. STORAGE KEYS

    var USERS_KEY = "queueease_users_v2";
    var USER_KEY = "queueease_logged_user";
    var EMAIL_KEY = "queueease_logged_email";
    var ADMIN_KEY = "queueease_admin_logged";

    var API_URL = "https://queueease-olive.vercel.app/api/tokens";

    // 3. COMMON FUNCTIONS

    function showMessage(element, text, type) {
        if (!element) return;

        element.textContent = text;
        element.className = "message " + (type || "");
    }

    function showAlert(text) {
        if (!alertBox) return;

        alertBox.textContent = text;
        alertBox.classList.remove("hidden");
    }

    function hideAlert() {
        if (!alertBox) return;

        alertBox.textContent = "";
        alertBox.classList.add("hidden");
    }

    function getUsers() {
        try {
            return JSON.parse(localStorage.getItem(USERS_KEY)) || [];
        } catch (error) {
            return [];
        }
    }

    function saveUsers(users) {
        localStorage.setItem(USERS_KEY, JSON.stringify(users));
    }

    function normalizeEmail(email) {
        return String(email || "").trim().toLowerCase();
    }

    // 4. DATABASE FUNCTIONS

    async function getDatabaseTokens() {
        var response = await fetch(API_URL);
        var data = await response.json();

        if (!response.ok) {
            throw new Error(data.error || "Unable to load tokens.");
        }

        return data;
    }

    async function sendDatabaseRequest(endpoint, body) {
        var response = await fetch(API_URL + endpoint, {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify(body || {})
        });

        var data = await response.json();

        if (!response.ok) {
            throw new Error(data.error || "Request failed.");
        }

        return data;
    }

    // 5. LOGIN AND REGISTER TABS

    function showLogin() {
        loginForm.classList.remove("hidden");
        registerForm.classList.add("hidden");

        loginTab.classList.add("active");
        registerTab.classList.remove("active");

        showMessage(message, "", "");
    }

    function showRegister() {
        registerForm.classList.remove("hidden");
        loginForm.classList.add("hidden");

        registerTab.classList.add("active");
        loginTab.classList.remove("active");

        showMessage(message, "", "");
    }

    loginTab.addEventListener("click", showLogin);
    registerTab.addEventListener("click", showRegister);

    // 6. USER REGISTRATION

    registerForm.addEventListener("submit", function (event) {
        event.preventDefault();

        var name = document.getElementById("regName").value.trim();
        var email = normalizeEmail(
            document.getElementById("regEmail").value
        );
        var password = document.getElementById("regPassword").value;

        if (!name || !email || !password) {
            showMessage(message, "Please fill in all fields.", "error");
            return;
        }

        if (password.length < 6) {
            showMessage(message, "Password must contain at least 6 characters.", "error");
            return;
        }

        var users = getUsers();

        var alreadyExists = users.some(function (user) {
            return normalizeEmail(user.email) === email;
        });

        if (alreadyExists) {
            showMessage(message, "This email is already registered. Please log in.", "error");
            return;
        }

        users.push({
            name: name,
            email: email,
            password: password
        });

        saveUsers(users);

        registerForm.reset();
        showLogin();

        showMessage(message, "Account created successfully! Please log in.", "success");
    });

    // 7. USER LOGIN

    loginForm.addEventListener("submit", function (event) {
        event.preventDefault();

        var email = normalizeEmail(
            document.getElementById("loginEmail").value
        );
        var password = document.getElementById("loginPassword").value;

        var users = getUsers();

        var foundUser = users.find(function (user) {
            return normalizeEmail(user.email) === email &&
                   user.password === password;
        });

        if (!foundUser) {
            showMessage(message, "Email or password is incorrect.", "error");
            return;
        }

        localStorage.setItem(USER_KEY, foundUser.name);
        localStorage.setItem(EMAIL_KEY, email);

        loginForm.reset();
        showTokenPage(foundUser.name);
    });

    // 8. ADMIN LOGIN

    var ADMIN_EMAIL = "admin@queueease.com";
    var ADMIN_PASSWORD = "admin123";

    document.getElementById("showAdminLogin").addEventListener("click", function (event) {
        event.preventDefault();

        authSection.classList.add("hidden");
        adminLoginSection.classList.remove("hidden");
    });

    document.getElementById("backToUser").addEventListener("click", function (event) {
        event.preventDefault();

        adminLoginSection.classList.add("hidden");
        authSection.classList.remove("hidden");

        showMessage(adminMessage, "", "");
    });

    document.getElementById("adminLoginForm").addEventListener("submit", function (event) {
        event.preventDefault();

        var email = normalizeEmail(
            document.getElementById("adminEmail").value
        );
        var password = document.getElementById("adminPassword").value;

        if (email === ADMIN_EMAIL && password === ADMIN_PASSWORD) {
            localStorage.setItem(ADMIN_KEY, "yes");

            document.getElementById("adminLoginForm").reset();
            showDashboard();
        } else {
            showMessage(adminMessage, "Incorrect admin email or password.", "error");
        }
    });

    // 9. GENERATE TOKEN

    getTokenBtn.addEventListener("click", async function () {

        var email = normalizeEmail(localStorage.getItem(EMAIL_KEY));

        if (!email) {
            showAlert("Please log in first.");
            return;
        }

        getTokenBtn.disabled = true;

        try {
            var result = await sendDatabaseRequest("", {
                customer_name: email,
                phone: null
            });

            if (result.length > 0) {
                showAlert(
                    "Your token number is " +
                    result[0].token_number + "."
                );
            }

            await updateUserStatus();

        } catch (error) {
            console.error("Token error:", error);
            showAlert(error.message || "Unable to generate your token.");
        } finally {
            getTokenBtn.disabled = false;
        }
    });

    // 10. UPDATE USER DASHBOARD

    async function updateUserStatus() {

        if (userRefreshRunning) return;

        var email = normalizeEmail(localStorage.getItem(EMAIL_KEY));

        if (!email) return;

        userRefreshRunning = true;

        try {
            var tokens = await getDatabaseTokens();

            // Find this user's active token

            var myTokens = tokens.filter(function (token) {
                return normalizeEmail(token.customer_name) === email &&
                       (token.status === "waiting" ||
                        token.status === "serving");
            });

            // Use the latest active token if more than one exists

            myTokens.sort(function (a, b) {
                return b.token_number - a.token_number;
            });

            var myToken = myTokens.length > 0 ? myTokens[0] : null;

            // Find currently serving token

            var currentToken = tokens.find(function (token) {
                return token.status === "serving";
            });

            nowServingText.textContent = currentToken
                ? currentToken.token_number
                : "-";

            visitsText.textContent = "0";

            // No active token

            if (!myToken) {
                myTokenText.textContent = "-";
                peopleAheadText.textContent = "-";
                tokensBeforeText.textContent = "-";

                getTokenBtn.classList.remove("hidden");
                cancelBtn.classList.add("hidden");

                hideAlert();
                return;
            }

            // Display the user's actual token number

            myTokenText.textContent = myToken.token_number;

            getTokenBtn.classList.add("hidden");

            // If the user's turn has arrived

            if (myToken.status === "serving") {
                peopleAheadText.textContent = "0";
                tokensBeforeText.textContent = "0";

                cancelBtn.classList.add("hidden");

                showAlert("It is your turn! Please go to the counter.");
                return;
            }

            // Count waiting tokens ahead of this user

            var ahead = tokens.filter(function (token) {
                return token.status === "waiting" &&
                       token.token_number < myToken.token_number;
            }).length;

            peopleAheadText.textContent = ahead;
            tokensBeforeText.textContent = ahead;

            // Show cancellation button while waiting

            cancelBtn.classList.remove("hidden");

            if (ahead === 0) {
                showAlert("You are next! Please get ready.");
            } else if (ahead <= 2) {
                showAlert(
                    "Your turn is close. Only " +
                    ahead + " people ahead of you."
                );
            } else {
                hideAlert();
            }

        } catch (error) {
            console.error("Dashboard error:", error);

            // Do not erase the last displayed token during a temporary
            // network or server error.

            showAlert("Unable to refresh your queue. Your last displayed token is unchanged.");
        } finally {
            userRefreshRunning = false;
        }
    }

    // 11. CANCEL TOKEN

    cancelBtn.addEventListener("click", async function () {

        var email = normalizeEmail(localStorage.getItem(EMAIL_KEY));

        if (!email) return;

        var confirmCancel = confirm(
            "Are you sure you want to cancel your token?"
        );

        if (!confirmCancel) return;

        cancelBtn.disabled = true;

        try {
            await sendDatabaseRequest("/cancel", {
                customer_name: email
            });

            showAlert("Your token has been cancelled successfully.");

            await updateUserStatus();

        } catch (error) {
            console.error("Cancel error:", error);
            showAlert(error.message || "Unable to cancel your token.");
        } finally {
            cancelBtn.disabled = false;
        }
    });

    // 12. UPDATE ADMIN DASHBOARD

    async function updateDashboard() {

        if (adminRefreshRunning) return;

        adminRefreshRunning = true;

        try {
            var tokens = await getDatabaseTokens();

            var waitingTokens = tokens.filter(function (token) {
                return token.status === "waiting";
            });

            waitingTokens.sort(function (a, b) {
                return a.token_number - b.token_number;
            });

            var currentToken = tokens.find(function (token) {
                return token.status === "serving";
            });

            adminNowServing.textContent = currentToken
                ? currentToken.token_number
                : "-";

            waitingCountText.textContent = waitingTokens.length;

            waitingList.innerHTML = "";

            if (waitingTokens.length === 0) {
                var emptyItem = document.createElement("li");
                emptyItem.textContent = "No one is waiting.";
                waitingList.appendChild(emptyItem);
            } else {
                waitingTokens.forEach(function (person) {
                    var item = document.createElement("li");

                    item.textContent =
                        "Token " + person.token_number +
                        " - " + person.customer_name;

                    waitingList.appendChild(item);
                });
            }

            showMessage(dashMessage, "", "");

        } catch (error) {
            console.error("Admin dashboard error:", error);
            showMessage(dashMessage, "Unable to load the waiting list.", "error");
        } finally {
            adminRefreshRunning = false;
        }
    }

    // 13. ADMIN CALL NEXT

    callNextBtn.addEventListener("click", async function () {

        callNextBtn.disabled = true;

        try {
            var result = await sendDatabaseRequest("/call-next", {});

            showMessage(
                dashMessage,
                "Now serving token " + result[0].token_number + ".",
                "success"
            );

            await updateDashboard();

        } catch (error) {
            showMessage(dashMessage, error.message, "error");
        } finally {
            callNextBtn.disabled = false;
        }
    });

    // 14. ADMIN COMPLETE TOKEN

    completeBtn.addEventListener("click", async function () {

        completeBtn.disabled = true;

        try {
            var result = await sendDatabaseRequest("/complete", {});

            showMessage(
                dashMessage,
                "Token " + result[0].token_number + " completed successfully.",
                "success"
            );

            await updateDashboard();

        } catch (error) {
            showMessage(dashMessage, error.message, "error");
        } finally {
            completeBtn.disabled = false;
        }
    });

    // 15. SHOW USER PAGE

    function showTokenPage(name) {

        clearInterval(refreshTimer);

        authSection.classList.add("hidden");
        adminLoginSection.classList.add("hidden");
        dashboardSection.classList.add("hidden");

        tokenSection.classList.remove("hidden");

        document.getElementById("welcomeText").textContent =
            "Welcome, " + name + "!";

        updateUserStatus();
        startRefresh();
    }

    // 16. SHOW ADMIN PAGE

    function showDashboard() {

        clearInterval(refreshTimer);

        authSection.classList.add("hidden");
        adminLoginSection.classList.add("hidden");
        tokenSection.classList.add("hidden");

        dashboardSection.classList.remove("hidden");

        updateDashboard();
        startRefresh();
    }

    // 17. USER LOGOUT

    document.getElementById("logoutBtn").addEventListener("click", function () {

        localStorage.removeItem(USER_KEY);
        localStorage.removeItem(EMAIL_KEY);

        clearInterval(refreshTimer);

        tokenSection.classList.add("hidden");
        authSection.classList.remove("hidden");

        loginForm.reset();
        showLogin();
    });

    // 18. ADMIN LOGOUT

    document.getElementById("adminLogoutBtn").addEventListener("click", function () {

        localStorage.removeItem(ADMIN_KEY);

        clearInterval(refreshTimer);

        dashboardSection.classList.add("hidden");
        adminLoginSection.classList.add("hidden");
        authSection.classList.remove("hidden");

        loginForm.reset();
        showLogin();

        showMessage(dashMessage, "", "");
    });

    // 19. AUTOMATIC REFRESH

    function startRefresh() {

        clearInterval(refreshTimer);

        refreshTimer = setInterval(function () {

            if (!tokenSection.classList.contains("hidden")) {
                updateUserStatus();
            }

            if (!dashboardSection.classList.contains("hidden")) {
                updateDashboard();
            }

        }, 3000);
    }

    // 20. RESTORE LOGIN WHEN PAGE OPENS

    var loggedInUser = localStorage.getItem(USER_KEY);
    var loggedInEmail = localStorage.getItem(EMAIL_KEY);
    var adminLoggedIn = localStorage.getItem(ADMIN_KEY);

    if (adminLoggedIn === "yes") {
        showDashboard();

    } else if (loggedInUser && loggedInEmail) {
        showTokenPage(loggedInUser);

    } else {
        showLogin();
    }

});

// ==========================================
// APPLICATION STATE
// ==========================================
const API_BASE_URL = "http://localhost:8000";
let recipes = [];
let ingredients = [];
let selectedRecipe = null;
let currentFp = 0;

// Default production configuration for calculator
let productionParams = {
    panes: 7,
    paston: 250,
    total: 1750
};

// ==========================================
// INITIALIZATION & AUTHENTICATION
// ==========================================
document.addEventListener("DOMContentLoaded", () => {
    initApp();
});

async function apiFetch(url, options = {}) {
    options.headers = options.headers || {};
    const token = localStorage.getItem("token");
    if (token) {
        options.headers["Authorization"] = `Bearer ${token}`;
    }
    
    try {
        const response = await fetch(url, options);
        if (response.status === 401) {
            handleLogout();
            showNotification("Sesión expirada o no autorizada. Por favor inicie sesión.", "error");
            throw new Error("Sesión expirada");
        }
        return response;
    } catch (err) {
        console.error("API error:", err);
        throw err;
    }
}

async function initApp() {
    const token = localStorage.getItem("token");
    if (!token) {
        showLoginScreen();
        return;
    }
    
    hideLoginScreen();
    updateUserProfileBadge();
    
    await fetchIngredients(); // Fetch ingredients first as recipes depend on them for rendering & editing
    await fetchRecipes();
    switchView("recipes-view");
}

function showLoginScreen() {
    document.getElementById("login-view").style.display = "flex";
    document.querySelector(".app-container").style.display = "none";
}

function hideLoginScreen() {
    document.getElementById("login-view").style.display = "none";
    document.querySelector(".app-container").style.display = "flex";
}

function updateUserProfileBadge() {
    const username = localStorage.getItem("username");
    const role = localStorage.getItem("role");
    
    if (username && role) {
        document.getElementById("logged-username").innerText = username;
        document.getElementById("logged-role").innerText = role === "admin" ? "Administrador" : "Invitado";
        document.getElementById("user-profile-badge").style.display = "flex";
    } else {
        document.getElementById("user-profile-badge").style.display = "none";
    }
    
    applyRoleRestrictions(role);
}

function applyRoleRestrictions(role) {
    if (role === "invitado") {
        document.getElementById("btn-nav-new-recipe").style.display = "none";
        document.getElementById("btn-nav-ingredients").style.display = "none";
        document.getElementById("btn-header-action").style.display = "none";
        document.getElementById("btn-edit-calcrecipe").style.display = "none";
        document.getElementById("btn-change-password-icon").style.display = "none";
        
        const newIngBtn = document.querySelector("#ingredients-view .search-bar-container button");
        if (newIngBtn) newIngBtn.style.display = "none";
    } else {
        document.getElementById("btn-nav-new-recipe").style.display = "flex";
        document.getElementById("btn-nav-ingredients").style.display = "flex";
        document.getElementById("btn-edit-calcrecipe").style.display = "inline-flex";
        document.getElementById("btn-change-password-icon").style.display = "inline-flex";
        
        const newIngBtn = document.querySelector("#ingredients-view .search-bar-container button");
        if (newIngBtn) newIngBtn.style.display = "inline-flex";
    }
}

async function handleLogin(event) {
    event.preventDefault();
    const usernameInput = document.getElementById("login-username").value;
    const passwordInput = document.getElementById("login-password").value;
    const errorMsg = document.getElementById("login-error");
    
    errorMsg.style.display = "none";
    
    try {
        const response = await fetch(`${API_BASE_URL}/auth/login`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                username: usernameInput,
                password: passwordInput
            })
        });
        
        if (!response.ok) {
            const errData = await response.json();
            throw new Error(errData.detail || "Usuario o contraseña incorrectos.");
        }
        
        const data = await response.json();
        
        localStorage.setItem("token", data.token);
        localStorage.setItem("username", data.username);
        localStorage.setItem("role", data.role);
        
        hideLoginScreen();
        await initApp();
        showNotification(`¡Bienvenido, ${data.username}!`);
    } catch (error) {
        errorMsg.style.display = "flex";
        document.getElementById("login-error-text").innerText = error.message;
    }
}

function handleLogout() {
    localStorage.removeItem("token");
    localStorage.removeItem("username");
    localStorage.removeItem("role");
    showLoginScreen();
}


// ==========================================
// VIEW ROUTING
// ==========================================
function switchView(viewId) {
    const userRole = localStorage.getItem("role");
    const isGuest = userRole === "invitado";
    
    if (viewId === "ingredients-view" && isGuest) {
        // Redirigir a recetas si un invitado intenta entrar a ingredientes
        switchView("recipes-view");
        return;
    }

    // Hide all views
    document.querySelectorAll(".content-view").forEach(view => {
        view.classList.remove("active");
    });
    
    // Deactivate all nav links
    document.querySelectorAll(".nav-link").forEach(link => {
        link.classList.remove("active");
    });

    // Show target view
    const targetView = document.getElementById(viewId);
    if (targetView) {
        targetView.classList.add("active");
    }

    // Update active nav link
    if (viewId === "recipes-view") {
        document.getElementById("btn-nav-recipes").classList.add("active");
        document.getElementById("view-title").innerText = "Recetas de Pan";
        document.getElementById("view-subtitle").innerText = "Gestiona tus fórmulas y calcula los pesos exactos de tus masas";
        if (isGuest) {
            document.getElementById("btn-header-action").style.display = "none";
        } else {
            document.getElementById("btn-header-action").style.display = "inline-flex";
            document.getElementById("btn-header-action").innerHTML = '<i class="fa-solid fa-plus"></i> Nueva Receta';
            document.getElementById("btn-header-action").onclick = openNewRecipeForm;
        }
    } else if (viewId === "ingredients-view") {
        document.getElementById("btn-nav-ingredients").classList.add("active");
        document.getElementById("view-title").innerText = "Ingredientes Base";
        document.getElementById("view-subtitle").innerText = "Gestiona los costos por kilogramo y comentarios de tus insumos";
        if (isGuest) {
            document.getElementById("btn-header-action").style.display = "none";
        } else {
            document.getElementById("btn-header-action").style.display = "inline-flex";
            document.getElementById("btn-header-action").innerHTML = '<i class="fa-solid fa-plus"></i> Nuevo Ingrediente';
            document.getElementById("btn-header-action").onclick = openNewIngredientModal;
        }
    } else if (viewId === "calculator-view") {
        document.getElementById("view-title").innerText = "Calculadora de Fórmula";
        document.getElementById("view-subtitle").innerText = "Ajusta la cantidad de masa para obtener las medidas en gramos";
        document.getElementById("btn-header-action").style.display = "none";
    } else if (viewId === "recipe-form-view") {
        document.getElementById("btn-nav-recipes").classList.add("active");
        document.getElementById("view-title").innerText = "Formulario de Receta";
        document.getElementById("view-subtitle").innerText = "Configura los ingredientes y parámetros de fermentación";
        document.getElementById("btn-header-action").style.display = "none";
    }
}

// ==========================================
// TOAST NOTIFICATIONS
// ==========================================
function showNotification(message, type = "success") {
    const container = document.getElementById("notification-container");
    const toast = document.createElement("div");
    toast.className = `toast ${type}`;
    
    const icon = type === "success" 
        ? '<i class="fa-solid fa-circle-check"></i>' 
        : '<i class="fa-solid fa-circle-exclamation"></i>';
        
    toast.innerHTML = `
        ${icon}
        <span>${message}</span>
    `;
    
    container.appendChild(toast);
    
    // Animate out and remove
    setTimeout(() => {
        toast.style.animation = "slideIn 0.3s reverse forwards";
        setTimeout(() => {
            toast.remove();
        }, 300);
    }, 3000);
}

// ==========================================
// INGREDIENTS API & CRUD
// ==========================================
async function fetchIngredients() {
    try {
        const response = await apiFetch(`${API_BASE_URL}/ingredientes`);
        if (!response.ok) throw new Error("Error al cargar ingredientes");
        ingredients = await response.ok ? await response.json() : [];
        renderIngredientsTable();
    } catch (error) {
        console.error(error);
        showNotification("No se pudo conectar con el servidor de base de datos.", "error");
    }
}

function renderIngredientsTable() {
    const tbody = document.getElementById("ingredients-table-body");
    tbody.innerHTML = "";
    
    const userRole = localStorage.getItem("role");
    const isGuest = userRole === "invitado";
    
    // Hide or show table column header
    const thActions = document.querySelector("#ingredients-view table thead th:nth-child(4)");
    if (thActions) {
        thActions.style.display = isGuest ? "none" : "";
    }
    
    if (ingredients.length === 0) {
        tbody.innerHTML = `
            <tr>
                <td colspan="${isGuest ? 3 : 4}" class="text-center" style="color: var(--text-muted); padding: 3rem 0;">
                    <i class="fa-solid fa-folder-open" style="font-size: 2rem; margin-bottom: 0.5rem; display: block;"></i>
                    No hay ingredientes registrados. Crea uno nuevo.
                </td>
            </tr>
        `;
        return;
    }
    
    ingredients.forEach(ing => {
        const tr = document.createElement("tr");
        const formattedCost = parseFloat(ing.costo) < 0.01 
            ? parseFloat(ing.costo).toFixed(4) 
            : parseFloat(ing.costo).toFixed(2);
            
        let actionsCellHtml = "";
        if (!isGuest) {
            actionsCellHtml = `
                <td class="text-center">
                    <div class="actions-cell">
                        <button class="btn btn-secondary btn-icon-only btn-small" onclick="openEditIngredientModal(${ing.id})" title="Editar">
                            <i class="fa-solid fa-pen"></i>
                        </button>
                        <button class="btn btn-danger btn-icon-only btn-small" onclick="deleteIngredient(${ing.id})" title="Eliminar">
                            <i class="fa-solid fa-trash"></i>
                        </button>
                    </div>
                </td>
            `;
        }
        
        tr.innerHTML = `
            <td class="font-bold">${escapeHtml(ing.nombre)}</td>
            <td class="text-right">$${formattedCost}/g</td>
            <td style="color: var(--text-secondary);">${escapeHtml(ing.comentarios || '-')}</td>
            ${actionsCellHtml}
        `;
        tbody.appendChild(tr);
    });
}

function openNewIngredientModal() {
    document.getElementById("ingredient-modal-title").innerText = "Nuevo Ingrediente";
    document.getElementById("form-ing-id").value = "";
    document.getElementById("ingredient-form").reset();
    document.getElementById("ingredient-modal").classList.add("active");
}

function openEditIngredientModal(id) {
    const ing = ingredients.find(i => i.id === id);
    if (!ing) return;
    
    document.getElementById("ingredient-modal-title").innerText = "Editar Ingrediente";
    document.getElementById("form-ing-id").value = ing.id;
    document.getElementById("form-ing-nombre").value = ing.nombre;
    document.getElementById("form-ing-costo").value = ing.costo;
    document.getElementById("form-ing-comentarios").value = ing.comentarios || "";
    
    document.getElementById("ingredient-modal").classList.add("active");
}

function closeIngredientModal() {
    document.getElementById("ingredient-modal").classList.remove("active");
}

async function saveIngredient(event) {
    event.preventDefault();
    
    const id = document.getElementById("form-ing-id").value;
    const data = {
        nombre: document.getElementById("form-ing-nombre").value,
        costo: parseFloat(document.getElementById("form-ing-costo").value),
        comentarios: document.getElementById("form-ing-comentarios").value || null
    };
    
    const url = id ? `${API_BASE_URL}/ingredientes/${id}` : `${API_BASE_URL}/ingredientes`;
    const method = id ? "PUT" : "POST";
    
    try {
        const response = await apiFetch(url, {
            method: method,
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(data)
        });
        
        if (!response.ok) {
            const errData = await response.json();
            throw new Error(errData.detail || "Error al guardar ingrediente");
        }
        
        showNotification(id ? "Ingrediente actualizado" : "Ingrediente creado con éxito");
        closeIngredientModal();
        await fetchIngredients();
    } catch (error) {
        showNotification(error.message, "error");
    }
}

async function deleteIngredient(id) {
    if (!confirm("¿Está seguro de que desea eliminar este ingrediente?")) return;
    
    try {
        const response = await apiFetch(`${API_BASE_URL}/ingredientes/${id}`, {
            method: "DELETE"
        });
        
        if (!response.ok) {
            const errData = await response.json();
            throw new Error(errData.detail || "Error al eliminar ingrediente");
        }
        
        showNotification("Ingrediente eliminado");
        await fetchIngredients();
    } catch (error) {
        showNotification(error.message, "error");
    }
}

function filterIngredients() {
    const query = document.getElementById("ingredient-search").value.toLowerCase();
    const rows = document.querySelectorAll("#ingredients-table-body tr");
    
    rows.forEach(row => {
        const text = row.innerText.toLowerCase();
        if (text.includes(query) || query === "") {
            row.style.display = "";
        } else {
            row.style.display = "none";
        }
    });
}

// ==========================================
// RECIPES API & CRUD
// ==========================================
async function fetchRecipes() {
    try {
        const response = await apiFetch(`${API_BASE_URL}/recetas`);
        if (!response.ok) throw new Error("Error al cargar recetas");
        recipes = await response.json();
        renderRecipesGrid();
    } catch (error) {
        console.error(error);
        showNotification("No se pudieron cargar las recetas.", "error");
    }
}

function renderRecipesGrid() {
    const grid = document.getElementById("recipes-grid");
    grid.innerHTML = "";
    
    const userRole = localStorage.getItem("role");
    const isGuest = userRole === "invitado";
    
    if (recipes.length === 0) {
        grid.innerHTML = `
            <div class="loading-spinner">
                <i class="fa-solid fa-folder-open" style="font-size: 3rem;"></i>
                <p>No tienes recetas registradas aún. ¡Crea tu primera receta!</p>
            </div>
        `;
        return;
    }
    
    recipes.forEach(recipe => {
        const card = document.createElement("div");
        card.className = "card glass-card recipe-card";
        card.onclick = () => openCalculator(recipe.id);
        
        // Sum total percentage
        const totalPct = recipe.ingredientes.reduce((sum, ing) => sum + parseFloat(ing.porcentaje), 0);
        
        let cardActionsHtml = `
            <button class="btn btn-primary btn-small" onclick="openCalculator(${recipe.id})">
                <i class="fa-solid fa-calculator"></i> Calcular
            </button>
        `;
        if (!isGuest) {
            cardActionsHtml += `
                <button class="btn btn-secondary btn-icon-only btn-small" onclick="openEditRecipeForm(${recipe.id})" title="Editar">
                    <i class="fa-solid fa-pen"></i>
                </button>
                <button class="btn btn-danger btn-icon-only btn-small" onclick="deleteRecipe(${recipe.id}, event)" title="Eliminar">
                    <i class="fa-solid fa-trash"></i>
                </button>
            `;
        }
        
        card.innerHTML = `
            <div class="recipe-card-header">
                <h3>${escapeHtml(recipe.nombre)}</h3>
                <p class="description">${escapeHtml(recipe.descripcion || "Sin descripción disponible.")}</p>
            </div>
            
            <div class="recipe-card-specs">
                <div class="spec-item" title="Fermentación Inicial / Final">
                    <i class="fa-solid fa-hourglass-half"></i>
                    <span>FI: ${recipe.fermentacion_inicial ?? 0}m | FF: ${recipe.fermentacion_final ?? 0}m</span>
                </div>
                <div class="spec-item" title="Temperatura de horneado">
                    <i class="fa-solid fa-fire-burner"></i>
                    <span>Horno: ${recipe.temperatura_horneado ?? 200}°C</span>
                </div>
                <div class="spec-item" title="Tiempo de horneado">
                    <i class="fa-solid fa-clock"></i>
                    <span>Tiempo: ${recipe.tiempo_horneado ?? 25} min</span>
                </div>
                <div class="spec-item" title="Total Porcentaje Panadero">
                    <i class="fa-solid fa-chart-pie"></i>
                    <span>Total: ${totalPct.toFixed(1)}%</span>
                </div>
            </div>
            
            <div class="recipe-card-actions" onclick="event.stopPropagation();">
                ${cardActionsHtml}
            </div>
        `;
        grid.appendChild(card);
    });
}

function filterRecipes() {
    const query = document.getElementById("recipe-search").value.toLowerCase();
    const cards = document.querySelectorAll(".recipe-card");
    
    cards.forEach(card => {
        const title = card.querySelector("h3").innerText.toLowerCase();
        const desc = card.querySelector(".description").innerText.toLowerCase();
        if (title.includes(query) || desc.includes(query)) {
            card.style.display = "";
        } else {
            card.style.display = "none";
        }
    });
}

async function deleteRecipe(id, event) {
    if (event) event.stopPropagation();
    if (!confirm("¿Está seguro de que desea eliminar esta receta?")) return;
    
    try {
        const response = await apiFetch(`${API_BASE_URL}/recetas/${id}`, {
            method: "DELETE"
        });
        
        if (!response.ok) throw new Error("Error al eliminar la receta");
        
        showNotification("Receta eliminada exitosamente");
        await fetchRecipes();
        
        // If we are currently calculating this recipe, go back to grid
        if (selectedRecipe && selectedRecipe.id === id) {
            switchView("recipes-view");
        }
    } catch (error) {
        showNotification(error.message, "error");
    }
}

// ==========================================
// RECIPE FORM CREATION & EDITING
// ==========================================
function openNewRecipeForm() {
    document.getElementById("form-recipe-title").innerText = "Nueva Receta";
    document.getElementById("form-recipe-id").value = "";
    document.getElementById("recipe-form").reset();
    
    const editor = document.getElementById("ingredients-editor-container");
    editor.innerHTML = "";
    
    // Add default Harina row if we have a Harina ingredient
    const flourIng = ingredients.find(i => i.nombre.toLowerCase().includes("harina"));
    const flourId = flourIng ? flourIng.id : "";
    addIngredientRow(flourId, 100);
    
    switchView("recipe-form-view");
}

function openEditRecipeForm(id) {
    const recipe = recipes.find(r => r.id === id);
    if (!recipe) return;
    
    document.getElementById("form-recipe-title").innerText = "Editar Receta";
    document.getElementById("form-recipe-id").value = recipe.id;
    document.getElementById("form-recipe-nombre").value = recipe.nombre;
    document.getElementById("form-recipe-descripcion").value = recipe.descripcion || "";
    document.getElementById("form-recipe-fi").value = recipe.fermentacion_inicial ?? "";
    document.getElementById("form-recipe-ff").value = recipe.fermentacion_final ?? "";
    document.getElementById("form-recipe-descanso").value = recipe.descanso_mesa ?? "";
    document.getElementById("form-recipe-temp").value = recipe.temperatura_horneado ?? "";
    document.getElementById("form-recipe-tiempo-horno").value = recipe.tiempo_horneado ?? "";
    document.getElementById("form-recipe-barniz").value = recipe.barniz_corte || "";
    
    const editor = document.getElementById("ingredients-editor-container");
    editor.innerHTML = "";
    
    recipe.ingredientes.forEach(ri => {
        addIngredientRow(ri.ingrediente_id, ri.porcentaje);
    });
    
    if (recipe.ingredientes.length === 0) {
        addIngredientRow();
    }
    
    switchView("recipe-form-view");
}

function cancelRecipeForm() {
    switchView("recipes-view");
}

function addIngredientRow(selectedIngId = "", porcentaje = "") {
    const container = document.getElementById("ingredients-editor-container");
    
    const row = document.createElement("div");
    row.className = "ingredient-row-edit";
    
    // Create Select elements
    let selectHtml = `<select required class="form-ingredient-select">
        <option value="" disabled ${selectedIngId === "" ? "selected" : ""}>Seleccione ingrediente...</option>`;
        
    ingredients.forEach(ing => {
        const formattedCost = parseFloat(ing.costo) < 0.01 
            ? parseFloat(ing.costo).toFixed(4) 
            : parseFloat(ing.costo).toFixed(2);
        selectHtml += `<option value="${ing.id}" ${ing.id == selectedIngId ? "selected" : ""}>
            ${escapeHtml(ing.nombre)} ($${formattedCost}/g)
        </option>`;
    });
    selectHtml += `</select>`;
    
    row.innerHTML = `
        <div class="form-group" style="margin-bottom: 0;">
            ${selectHtml}
        </div>
        <div class="form-group" style="margin-bottom: 0;">
            <div class="input-number-wrapper">
                <input type="number" step="0.01" min="0" required class="form-ingredient-pct" placeholder="Porcentaje" value="${porcentaje}" style="padding-right: 2.2rem;">
                <span class="input-unit">%</span>
            </div>
        </div>
        <button type="button" class="btn btn-danger btn-icon-only" onclick="removeIngredientRow(this)" title="Eliminar fila">
            <i class="fa-solid fa-trash"></i>
        </button>
    `;
    
    container.appendChild(row);
}

function removeIngredientRow(button) {
    const row = button.closest(".ingredient-row-edit");
    const container = document.getElementById("ingredients-editor-container");
    
    // Keep at least one row
    if (container.querySelectorAll(".ingredient-row-edit").length > 1) {
        row.remove();
    } else {
        showNotification("La receta debe tener al menos un ingrediente", "error");
    }
}

async function saveRecipe(event) {
    event.preventDefault();
    
    const id = document.getElementById("form-recipe-id").value;
    
    // Build ingredients array from form rows
    const ingredientRows = document.querySelectorAll(".ingredient-row-edit");
    const recipeIngredients = [];
    let hasFlourBaseline = false;
    
    for (let row of ingredientRows) {
        const select = row.querySelector(".form-ingredient-select");
        const pctInput = row.querySelector(".form-ingredient-pct");
        
        if (!select.value || !pctInput.value) {
            showNotification("Por favor completa todos los campos de ingredientes", "error");
            return;
        }
        
        const ingId = parseInt(select.value);
        const percentage = parseFloat(pctInput.value);
        
        recipeIngredients.push({
            ingrediente_id: ingId,
            porcentaje: percentage
        });
        
        // Find if it's flour (based on name including 'harina')
        const ingDetails = ingredients.find(i => i.id === ingId);
        if (ingDetails && ingDetails.nombre.toLowerCase().includes("harina") && percentage === 100) {
            hasFlourBaseline = true;
        }
    }
    
    // We display a warning if they don't have a 100% flour baseline, but let them save
    if (!hasFlourBaseline) {
        const confirmSave = confirm("Advertencia: No se encontró ningún ingrediente tipo 'Harina' con porcentaje del 100%. En panadería, la harina representa la base (100%). ¿Deseas guardar la receta de todas formas?");
        if (!confirmSave) return;
    }
    
    const data = {
        nombre: document.getElementById("form-recipe-nombre").value,
        descripcion: document.getElementById("form-recipe-descripcion").value || null,
        fermentacion_inicial: parseInt(document.getElementById("form-recipe-fi").value) || 0,
        fermentacion_final: parseInt(document.getElementById("form-recipe-ff").value) || 0,
        descanso_mesa: parseInt(document.getElementById("form-recipe-descanso").value) || 0,
        temperatura_horneado: parseInt(document.getElementById("form-recipe-temp").value) || 200,
        tiempo_horneado: parseInt(document.getElementById("form-recipe-tiempo-horno").value) || 0,
        barniz_corte: document.getElementById("form-recipe-barniz").value || null,
        ingredientes: recipeIngredients
    };
    
    const url = id ? `${API_BASE_URL}/recetas/${id}` : `${API_BASE_URL}/recetas`;
    const method = id ? "PUT" : "POST";
    
    try {
        const response = await apiFetch(url, {
            method: method,
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(data)
        });
        
        if (!response.ok) {
            const errData = await response.json();
            throw new Error(errData.detail || "Error al guardar receta");
        }
        
        showNotification(id ? "Receta actualizada con éxito" : "Receta creada con éxito");
        await fetchRecipes();
        switchView("recipes-view");
    } catch (error) {
        showNotification(error.message, "error");
    }
}

// ==========================================
// CALCULATOR CONTROLLER
// ==========================================
function openCalculator(recipeId) {
    const recipe = recipes.find(r => r.id === recipeId);
    if (!recipe) return;
    
    selectedRecipe = recipe;
    
    // Set UI elements
    document.getElementById("calc-recipe-name").innerText = recipe.nombre;
    document.getElementById("proc-fi").innerText = `${recipe.fermentacion_inicial ?? 0} minutos`;
    document.getElementById("proc-ff").innerText = `${recipe.fermentacion_final ?? 0} minutos`;
    document.getElementById("proc-descanso").innerText = `${recipe.descanso_mesa ?? 0} minutos`;
    document.getElementById("proc-horno").innerText = `${recipe.temperatura_horneado ?? 200}°C x ${recipe.tiempo_horneado ?? 25} min`;
    document.getElementById("proc-barniz-corte").innerText = recipe.barniz_corte || "Ninguno especificado";
    
    // Setup button redirects
    document.getElementById("btn-edit-calcrecipe").onclick = () => openEditRecipeForm(recipe.id);
    
    // Reset column visibility toggles to unchecked (hidden by default)
    document.getElementById("toggle-pct").checked = false;
    document.getElementById("toggle-cost").checked = false;
    document.getElementById("calculator-table").classList.add("hide-pct", "hide-cost");
    
    const totalPct = recipe.ingredientes.reduce((sum, ing) => sum + parseFloat(ing.porcentaje), 0);
    
    // Initialize Fp dynamically
    currentFp = totalPct > 0 ? productionParams.total / totalPct : 0;
    
    // Initialize calculator input fields
    document.getElementById("calc-panes").value = productionParams.panes;
    document.getElementById("calc-paston").value = productionParams.paston;
    document.getElementById("calc-masa-total").value = productionParams.total;
    
    // Calculate initial values
    calculateWeights();
    
    switchView("calculator-view");
}
 
function recalculateDough(changedSource) {
    let panes = parseInt(document.getElementById("calc-panes").value) || 0;
    let paston = parseFloat(document.getElementById("calc-paston").value) || 0;
    let total = parseFloat(document.getElementById("calc-masa-total").value) || 0;
    
    if (changedSource === "panes" || changedSource === "paston") {
        total = panes * paston;
        document.getElementById("calc-masa-total").value = Math.round(total);
    } else if (changedSource === "total") {
        if (panes > 0) {
            paston = total / panes;
            document.getElementById("calc-paston").value = Math.round(paston * 10) / 10;
        } else {
            panes = 1;
            paston = total;
            document.getElementById("calc-panes").value = 1;
            document.getElementById("calc-paston").value = total;
        }
    }
    
    // Recalculate Fp based on the new total weight
    const totalPct = selectedRecipe.ingredientes.reduce((sum, ing) => sum + parseFloat(ing.porcentaje), 0);
    currentFp = totalPct > 0 ? total / totalPct : 0;
    
    // Store current state globally
    productionParams = { panes, paston, total };
    
    calculateWeights();
}

function calculateWeights() {
    if (!selectedRecipe) return;
    
    // Use the current Fp value (which is either the DB value on load, or calculated from new totals)
    const fp = currentFp;
    
    // Display Fp: show calculated Fp with 3 decimal places
    document.getElementById("calc-fp-value").innerText = fp.toFixed(3);
    
    // Render the ingredient rows
    const tbody = document.getElementById("calculator-table-body");
    tbody.innerHTML = "";
    
    let calculatedTotalGr = 0;
    let calculatedTotalCost = 0;
    
    // Calculate total percentage
    const totalPercentage = selectedRecipe.ingredientes.reduce((sum, ing) => sum + parseFloat(ing.porcentaje), 0);
    
    selectedRecipe.ingredientes.forEach(ri => {
        // Grams = percentage * Fp
        const rawGr = parseFloat(ri.porcentaje) * fp;
        const roundedGr = Math.round(rawGr);
        
        // Cost = rawGr * ingredient_unit_cost (price is per gram)
        const unitCost = parseFloat(ri.ingrediente.costo);
        const cost = rawGr * unitCost;
        
        calculatedTotalGr += roundedGr;
        calculatedTotalCost += cost;
        
        const tr = document.createElement("tr");
        tr.innerHTML = `
            <td class="font-bold">${escapeHtml(ri.ingrediente.nombre)}</td>
            <td class="text-right">${parseFloat(ri.porcentaje).toFixed(2)}%</td>
            <td class="text-right">${roundedGr.toLocaleString("es-ES")} g</td>
            <td class="text-right text-secondary">$${cost.toFixed(2)}</td>
        `;
        tbody.appendChild(tr);
    });
    
    // Update Totals Footer
    document.getElementById("total-pct").innerText = `${totalPercentage.toFixed(2)}%`;
    document.getElementById("total-gr").innerText = `${calculatedTotalGr.toLocaleString("es-ES")} g`;
    document.getElementById("total-cost").innerText = `$${calculatedTotalCost.toFixed(2)}`;
}

// ==========================================
// UTILITY FUNCTIONS
// ==========================================
function escapeHtml(str) {
    if (typeof str !== "string") return str;
    return str
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#039;");
}

function toggleTableColumn(column) {
    const table = document.getElementById("calculator-table");
    const checkbox = document.getElementById(`toggle-${column}`);
    if (checkbox.checked) {
        table.classList.remove(`hide-${column}`);
    } else {
        table.classList.add(`hide-${column}`);
    }
}

// ==========================================
// ADMIN PASSWORD CHANGE
// ==========================================
function openChangePasswordModal() {
    document.getElementById("change-password-form").reset();
    document.getElementById("change-password-modal").classList.add("active");
}

function closeChangePasswordModal() {
    document.getElementById("change-password-modal").classList.remove("active");
}

async function handleChangePassword(event) {
    event.preventDefault();
    
    const currentPassword = document.getElementById("form-pwd-current").value;
    const newPassword = document.getElementById("form-pwd-new").value;
    const confirmPassword = document.getElementById("form-pwd-confirm").value;
    
    if (newPassword !== confirmPassword) {
        showNotification("Las nuevas contraseñas no coinciden.", "error");
        return;
    }
    
    try {
        const response = await apiFetch(`${API_BASE_URL}/auth/change-password`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                current_password: currentPassword,
                new_password: newPassword
            })
        });
        
        if (!response.ok) {
            const errData = await response.json();
            throw new Error(errData.detail || "Error al actualizar la contraseña.");
        }
        
        showNotification("Contraseña actualizada con éxito. Inicie sesión nuevamente.");
        closeChangePasswordModal();
        
        // Log out immediately to force re-authentication with new password
        setTimeout(() => {
            handleLogout();
        }, 1500);
    } catch (error) {
        showNotification(error.message, "error");
    }
}

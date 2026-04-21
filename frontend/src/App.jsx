import { useEffect, useMemo, useState } from "react";
import { api, setAuthToken } from "./api";

const tokenKey = "auth_token";
const defaultUser = { email: "", is_admin: false, last_login: null };

function formatDate(value) {
  if (!value) return "First login";
  return new Date(value).toLocaleString();
}

export default function App() {
  const [mode, setMode] = useState("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [token, setToken] = useState(localStorage.getItem(tokenKey) || "");
  const [message, setMessage] = useState("");
  const [currentTime, setCurrentTime] = useState("");
  const [user, setUser] = useState(defaultUser);
  const [activePanel, setActivePanel] = useState("items");

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [items, setItems] = useState([]);
  const [editingId, setEditingId] = useState(null);

  const [adminSummary, setAdminSummary] = useState({ user_count: 0, admin_count: 0, item_count: 0 });
  const [adminUsers, setAdminUsers] = useState([]);
  const [adminItems, setAdminItems] = useState([]);
  const [adminForm, setAdminForm] = useState({ id: null, email: "", password: "", is_admin: false });

  useEffect(() => {
    setAuthToken(token);
    if (token) {
      loadItems();
      loadMe();
    } else {
      setUser(defaultUser);
      setAdminUsers([]);
      setAdminItems([]);
    }
  }, [token]);

  useEffect(() => {
    if (token && user.is_admin) {
      loadAdminData();
    }
  }, [token, user.is_admin]);

  useEffect(() => {
    const timer = setInterval(() => {
      setCurrentTime(new Date().toISOString());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  async function loadMe() {
    try {
      const { data } = await api.get("/auth/me");
      setUser({
        email: data.email,
        is_admin: data.is_admin,
        last_login: data.last_login,
      });
    } catch {
      // Silent fail for expired tokens.
    }
  }

  async function loadAdminData() {
    try {
      const [summaryResponse, usersResponse, itemsResponse] = await Promise.all([
        api.get("/admin/summary"),
        api.get("/admin/users"),
        api.get("/admin/items"),
      ]);

      setAdminSummary(summaryResponse.data);
      setAdminUsers(usersResponse.data);
      setAdminItems(itemsResponse.data);
    } catch {
      setMessage("Failed to load admin data");
    }
  }

  async function loadItems() {
    try {
      const { data } = await api.get("/items");
      setItems(data);
    } catch {
      setMessage("Failed to load items");
    }
  }

  async function handleRegister(e) {
    e.preventDefault();
    try {
      await api.post("/auth/register", { email, password });
      setMessage("Registration successful. Please login.");
      setMode("login");
    } catch (err) {
      setMessage(err.response?.data?.detail || "Registration failed");
    }
  }

  async function handleLogin(e) {
    e.preventDefault();
    try {
      const body = new URLSearchParams({ username: email, password });
      const { data } = await api.post("/auth/token", body, {
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
      });

      setToken(data.access_token);
      localStorage.setItem(tokenKey, data.access_token);
      setCurrentTime(data.current_time);
      setUser({
        email: data.email,
        is_admin: data.is_admin,
        last_login: data.last_login,
      });
      setActivePanel("items");
      setMessage(`Welcome ${data.email}`);
    } catch (err) {
      setMessage(err.response?.data?.detail || "Login failed");
    }
  }

  function logout() {
    setToken("");
    setAuthToken("");
    localStorage.removeItem(tokenKey);
    setItems([]);
    setMessage("Logged out");
    setTitle("");
    setDescription("");
    setEditingId(null);
    setUser(defaultUser);
    setActivePanel("items");
  }

  async function submitItem(e) {
    e.preventDefault();
    try {
      if (editingId) {
        await api.put(`/items/${editingId}`, { title, description });
      } else {
        await api.post("/items", { title, description });
      }
      setTitle("");
      setDescription("");
      setEditingId(null);
      loadItems();
    } catch {
      setMessage("Failed to save item");
    }
  }

  async function deleteItem(itemId) {
    try {
      await api.delete(`/items/${itemId}`);
      if (editingId === itemId) {
        setTitle("");
        setDescription("");
        setEditingId(null);
      }
      loadItems();
    } catch {
      setMessage("Failed to delete item");
    }
  }

  async function updateUserRole(targetUserId, isAdmin) {
    try {
      await api.put(`/admin/users/${targetUserId}/role`, { is_admin: isAdmin });
      loadAdminData();
      setMessage(isAdmin ? "User promoted to admin" : "Admin role removed");
    } catch (err) {
      setMessage(err.response?.data?.detail || "Failed to update user role");
    }
  }

  function resetAdminForm() {
    setAdminForm({ id: null, email: "", password: "", is_admin: false });
  }

  async function submitAdminUser(e) {
    e.preventDefault();
    try {
      if (adminForm.id) {
        await api.put(`/admin/users/${adminForm.id}`, {
          email: adminForm.email,
          password: adminForm.password || null,
          is_admin: adminForm.is_admin,
        });
        setMessage("User updated");
      } else {
        await api.post("/admin/users", {
          email: adminForm.email,
          password: adminForm.password,
          is_admin: adminForm.is_admin,
        });
        setMessage("User created");
      }
      resetAdminForm();
      loadAdminData();
    } catch (err) {
      setMessage(err.response?.data?.detail || "Failed to save user");
    }
  }

  function startEditUser(adminUser) {
    setAdminForm({
      id: adminUser.id,
      email: adminUser.email,
      password: "",
      is_admin: adminUser.is_admin,
    });
  }

  async function deleteUser(targetUserId) {
    try {
      await api.delete(`/admin/users/${targetUserId}`);
      loadAdminData();
      setMessage("User deleted");
    } catch (err) {
      setMessage(err.response?.data?.detail || "Failed to delete user");
    }
  }

  async function adminDeleteItem(itemId) {
    try {
      await api.delete(`/admin/items/${itemId}`);
      loadAdminData();
      if (activePanel === "items") {
        loadItems();
      }
      setMessage("Item deleted");
    } catch (err) {
      setMessage(err.response?.data?.detail || "Failed to delete item");
    }
  }

  const authCard = useMemo(
    () => (
      <form className="card" onSubmit={mode === "login" ? handleLogin : handleRegister}>
        <h2>{mode === "login" ? "Login" : "Register"}</h2>
        <input
          type="email"
          placeholder="Email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
        />
        <input
          type="password"
          placeholder="Password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
        />
        <button type="submit">{mode === "login" ? "Login" : "Create Account"}</button>
        <p className="switch">
          {mode === "login" ? "No account?" : "Already registered?"}
          <button
            type="button"
            className="linkBtn"
            onClick={() => setMode(mode === "login" ? "register" : "login")}
          >
            {mode === "login" ? "Register" : "Login"}
          </button>
        </p>
      </form>
    ),
    [mode, email, password]
  );

  if (!token) {
    return (
      <main className="container">
        <h1>FastAPI + React CRUD</h1>
        {authCard}
        {message && <p className="message">{message}</p>}
      </main>
    );
  }

  return (
    <main className="container">
      <h1>CRUD Dashboard</h1>

      <section className="stats">
        <div>
          <strong>Current Time:</strong> {formatDate(currentTime)}
        </div>
        <div>
          <strong>Last Login:</strong> {formatDate(user.last_login)}
        </div>
        <div>
          <strong>Role:</strong> {user.is_admin ? "Administrator" : "Standard User"}
        </div>
        <button onClick={logout}>Logout</button>
      </section>

      <section className="panelTabs">
        <button
          className={activePanel === "items" ? "tab activeTab" : "tab"}
          onClick={() => setActivePanel("items")}
        >
          My Dashboard
        </button>
        {user.is_admin && (
          <button
            className={activePanel === "admin" ? "tab activeTab" : "tab"}
            onClick={() => setActivePanel("admin")}
          >
            Admin Panel
          </button>
        )}
      </section>

      {activePanel === "items" ? (
        <>
          <form className="card" onSubmit={submitItem}>
            <h2>{editingId ? "Edit Item" : "Add Item"}</h2>
            <input
              type="text"
              placeholder="Title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
            />
            <textarea
              placeholder="Description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
            <button type="submit">{editingId ? "Update" : "Create"}</button>
          </form>

          <section className="card">
            <h2>Your Items</h2>
            {items.length === 0 ? (
              <p>No items yet.</p>
            ) : (
              <ul className="itemList">
                {items.map((item) => (
                  <li key={item.id}>
                    <div>
                      <h3>{item.title}</h3>
                      <p>{item.description}</p>
                    </div>
                    <div className="actions">
                      <button
                        onClick={() => {
                          setEditingId(item.id);
                          setTitle(item.title);
                          setDescription(item.description);
                        }}
                      >
                        Edit
                      </button>
                      <button className="danger" onClick={() => deleteItem(item.id)}>
                        Delete
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      ) : (
        <>
          <section className="summaryGrid">
            <article className="card statCard">
              <span>Total Users</span>
              <strong>{adminSummary.user_count}</strong>
            </article>
            <article className="card statCard">
              <span>Admins</span>
              <strong>{adminSummary.admin_count}</strong>
            </article>
            <article className="card statCard">
              <span>Total Items</span>
              <strong>{adminSummary.item_count}</strong>
            </article>
          </section>

          <section className="card">
            <div className="sectionHeader">
              <h2>Users</h2>
              <button onClick={loadAdminData}>Refresh</button>
            </div>
            <form className="adminUserForm" onSubmit={submitAdminUser}>
              <input
                type="email"
                placeholder="User email"
                value={adminForm.email}
                onChange={(e) => setAdminForm((current) => ({ ...current, email: e.target.value }))}
                required
              />
              <input
                type="password"
                placeholder={adminForm.id ? "New password (optional)" : "Password"}
                value={adminForm.password}
                onChange={(e) => setAdminForm((current) => ({ ...current, password: e.target.value }))}
                required={!adminForm.id}
              />
              <label className="checkboxRow">
                <input
                  type="checkbox"
                  checked={adminForm.is_admin}
                  onChange={(e) =>
                    setAdminForm((current) => ({ ...current, is_admin: e.target.checked }))
                  }
                />
                <span>Administrator</span>
              </label>
              <div className="actions">
                <button type="submit">{adminForm.id ? "Update User" : "Create User"}</button>
                {adminForm.id && (
                  <button type="button" className="tab" onClick={resetAdminForm}>
                    Cancel Edit
                  </button>
                )}
              </div>
            </form>
            <div className="dataTable">
              <div className="tableHead tableRow">
                <span>Email</span>
                <span>Role</span>
                <span>Items</span>
                <span>Last Login</span>
                <span>Actions</span>
              </div>
              {adminUsers.map((adminUser) => (
                <div className="tableRow" key={adminUser.id}>
                  <span>{adminUser.email}</span>
                  <span>
                    <span className={adminUser.is_admin ? "badge adminBadge" : "badge"}>
                      {adminUser.is_admin ? "Admin" : "User"}
                    </span>
                  </span>
                  <span>{adminUser.item_count}</span>
                  <span>{formatDate(adminUser.last_login)}</span>
                  <span className="actions">
                    <button onClick={() => startEditUser(adminUser)}>Edit</button>
                    <button
                      onClick={() => updateUserRole(adminUser.id, !adminUser.is_admin)}
                    >
                      {adminUser.is_admin ? "Remove Admin" : "Make Admin"}
                    </button>
                    <button
                      className="danger"
                      onClick={() => deleteUser(adminUser.id)}
                      disabled={adminUser.email === user.email}
                    >
                      Delete
                    </button>
                  </span>
                </div>
              ))}
            </div>
          </section>

          <section className="card">
            <h2>All Items</h2>
            <ul className="itemList">
              {adminItems.map((adminItem) => (
                <li key={adminItem.id}>
                  <div>
                    <h3>{adminItem.title}</h3>
                    <p>{adminItem.description}</p>
                    <small>Owner: {adminItem.owner_email}</small>
                  </div>
                  <div className="actions">
                    <button className="danger" onClick={() => adminDeleteItem(adminItem.id)}>
                      Delete
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        </>
      )}

      {message && <p className="message">{message}</p>}
    </main>
  );
}

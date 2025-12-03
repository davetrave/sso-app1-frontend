"use client";
import { useState, useEffect, useCallback, useMemo } from 'react';
import React from 'react';
import { usePathname, useSearchParams } from 'next/navigation';

// --- INTERFACE DEFINITIONS ---
interface Movie {
    id: number;
    name: string;
    genre: string;
    director: string;
    releaseDate: string | null;
}

// Interface for Create/Update input (matches C# MovieCreateUpdateDTO)
interface MovieFormInput {
    name: string;
    genre: string;
    director: string;
    releaseDate: string; 
}

// --- API & URL CONFIGURATION ---
// Base URL for the Movies API (Resource Server)
const MOVIES_API_BASE_URL: string = 'https://api.app1.localtest.me:7266/api/Movies';
// URL for the AuthApp login page (Identity Provider)
const LOGIN_URL: string = "http://auth.localtest.me:3000/login";
const LOGOUT_API_URL: string = 'https://api.auth.localtest.me:7295/api/Auth/logout';

// --- MOVIE FORM COMPONENT ---
// Reusable component for Create and Update forms
interface MovieFormProps {
    movie?: Movie;
    isModalOpen: boolean;
    onClose: () => void;
    onSave: (data: MovieFormInput, id?: number) => void;
}

const MovieForm: React.FC<MovieFormProps> = ({ movie, isModalOpen, onClose, onSave }) => {
    // Initialize form state from prop (for Update) or empty (for Create)
    const initialFormState: MovieFormInput = {
        name: movie?.name || '',
        genre: movie?.genre || '',
        director: movie?.director || '',
        releaseDate: movie?.releaseDate || '',
    };
    
    const [formData, setFormData] = useState<MovieFormInput>(initialFormState);

    // Reset form state when modal opens/closes
    useEffect(() => {
        setFormData(initialFormState);
    }, [isModalOpen, movie?.id]); 

    const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const { name, value } = e.target;
        setFormData(prev => ({ ...prev, [name]: value }));
    };

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        onSave(formData, movie?.id);
        onClose(); 
    };


    if (!isModalOpen) return null;

    return (
        <div style={modalStyle.overlay}>
            <div style={modalStyle.content}>
                <h2>{movie ? 'Update Movie' : 'Create New Movie'}</h2>
                <form onSubmit={handleSubmit} style={modalStyle.form}>
                    <label>Name:</label>
                    <input type="text" name="name" value={formData.name} onChange={handleChange} required />
                    
                    <label>Genre:</label>
                    <input type="text" name="genre" value={formData.genre} onChange={handleChange} required />
                    
                    <label>Director:</label>
                    <input type="text" name="director" value={formData.director} onChange={handleChange} />
                    
                    <label>Release Date:</label>
                    <input type="text" name="releaseDate" value={formData.releaseDate} onChange={handleChange} placeholder="YYYY-MM-DD" />
                    
                    <div style={modalStyle.buttonGroup}>
                        <button type="submit">{movie ? 'Save Changes' : 'Create Movie'}</button>
                        <button type="button" onClick={onClose} style={{ marginLeft: '10px' }}>Cancel</button>
                    </div>
                </form>
            </div>
        </div>
    );
};


// --- MAIN PAGE COMPONENT ---
export default function MoviesPage(): React.ReactElement {
    const [movies, setMovies] = useState<Movie[]>([]);
    const [loading, setLoading] = useState<boolean>(true);
    const [error, setError] = useState<string>('');
    const [isModalOpen, setIsModalOpen] = useState<boolean>(false);
    const [editingMovie, setEditingMovie] = useState<Movie | undefined>(undefined);
    // Hooks to get current page path and query
    const pathname = usePathname();
    const searchParams = useSearchParams();

    // 🔑 Construct the full URL to redirect back to
    const currentUrl = typeof window !== 'undefined' 
        ? window.location.href 
        : `${pathname}?${searchParams.toString()}`;
    
    // URL-encode the current page URL
    const encodedReturnUrl = encodeURIComponent(currentUrl);

    // FETCH/READ: API call to get all movies
    const fetchMovies = useCallback(async (): Promise<void> => {
        try {
            const response: Response = await fetch(MOVIES_API_BASE_URL, {
                method: 'GET',
                credentials: 'include', // Send the shared cookie
            });

            if (response.status === 401) {
                setError('Unauthorized. Redirecting to login...');
                setTimeout(() => { 
                  // 🔑 REDIRECT TO LOGIN WITH RETURN URL
                  window.location.href = `${LOGIN_URL}?returnUrl=${encodedReturnUrl}`; 
                }, 1000); 
                return;
            }

            if (!response.ok) {
                throw new Error(`API returned status: ${response.status}`);
            }

            const data: Movie[] = await response.json();
            setMovies(data);
        } catch (err: unknown) {
            console.error("Fetch error:", err);
            const errorMessage = err instanceof Error ? err.message : 'An unknown error occurred';
            setError(`Could not load movies: ${errorMessage}. Please check API (api.app1.localtest.me) status.`);
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        fetchMovies();
    }, [fetchMovies]);

    // ➕ CREATE & ✏️ UPDATE: API call for POST/PUT
    const handleSave = async (formData: MovieFormInput, id?: number): Promise<void> => {
        const isUpdate = typeof id === 'number';
        const url = isUpdate ? `${MOVIES_API_BASE_URL}/${id}` : MOVIES_API_BASE_URL;
        const method = isUpdate ? 'PUT' : 'POST';

        try {
            const response = await fetch(url, {
                method: method,
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(formData),
                credentials: 'include', // Send the shared cookie
            });

            if (response.status === 401 || response.status === 403) {
                 alert("Authorization failed. Check if you are logged in as an 'Admin' role.");
                 return;
            }
            
            if (!response.ok) {
                throw new Error(`Failed to ${isUpdate ? 'update' : 'create'} movie.`);
            }

            // Refresh list after successful operation
            await fetchMovies();
            alert(`Movie successfully ${isUpdate ? 'updated' : 'created'}.`);

        } catch (error) {
            console.error(error);
            alert(`Error: ${error instanceof Error ? error.message : 'An error occurred during save.'}`);
        }
    };

    // ❌ DELETE: API call for DELETE
    const handleDelete = async (id: number): Promise<void> => {
        if (!window.confirm("Are you sure you want to delete this movie?")) return;

        try {
            const response = await fetch(`${MOVIES_API_BASE_URL}/${id}`, {
                method: 'DELETE',
                credentials: 'include', // Send the shared cookie
            });

            if (response.status === 401 || response.status === 403) {
                 alert("Authorization failed. Check if you are logged in as an 'Admin' role.");
                 return;
            }

            if (!response.ok) {
                throw new Error('Failed to delete movie.');
            }

            // Update state locally or re-fetch
            setMovies(movies.filter(m => m.id !== id));
            alert('Movie successfully deleted.');

        } catch (error) {
            console.error(error);
            alert(`Error: ${error instanceof Error ? error.message : 'An error occurred during delete.'}`);
        }
    };

    // Modal Handlers
    const openCreateModal = () => {
        setEditingMovie(undefined); // Clear any previous editing state
        setIsModalOpen(true);
    };

    const openUpdateModal = (movie: Movie) => {
        setEditingMovie(movie);
        setIsModalOpen(true);
    };

    const closeModal = () => {
        setIsModalOpen(false);
        setEditingMovie(undefined);
    };

    // 🚪 LOGOUT: Clears the shared cookie and redirects
    const handleLogout = async () => {
        try {
            // Send a request to the AuthServer to expire the cookie
            const response = await fetch(LOGOUT_API_URL, {
                method: 'POST',
                credentials: 'include', // Ensures the current cookie is sent to the server
            });

            if (response.ok) {
                alert('Logout successful. You have been logged out of all applications.');
            } else {
                // Handle cases where the logout endpoint might not be perfectly reached
                console.warn('Logout endpoint did not return OK, attempting redirect anyway.');
            }

            // Regardless of the server response, redirect to the main login page
            window.location.href = LOGIN_URL;

        } catch (error) {
            console.error("Logout error:", error);
            alert('An error occurred during logout. Redirecting to login.');
            window.location.href = LOGIN_URL;
        }
    };


    if (loading) return <div style={style.padding}>Loading Movies...</div>;
    if (error) return <div style={{...style.padding, color: 'red'}}>{error}</div>;

    return (
        <div style={style.padding}>
            <div style={style.headerBar}>
              <h1>🎬 SSO Movies CRUD Dashboard</h1>
              <button onClick={handleLogout} style={style.logoutButton}>
                  Log Out
              </button>
          </div>
            <p>Role check: **Admin** role is required for Create/Update/Delete operations.</p>
            
            <button onClick={openCreateModal} style={style.createButton}>
                + Create New Movie
            </button>
            
            <table style={style.table}>
                <thead>
                    <tr>
                        <th style={style.th}>ID</th>
                        <th style={style.th}>Name</th>
                        <th style={style.th}>Genre</th>
                        <th style={style.th}>Director</th>
                        <th style={style.th}>Release Date</th>
                        <th style={style.th}>Actions</th>
                    </tr>
                </thead>
                <tbody>
                    {movies.map((movie) => (
                        <tr key={movie.id} style={style.tr}>
                            <td style={style.td}>{movie.id}</td>
                            <td style={style.td}>{movie.name}</td>
                            <td style={style.td}>{movie.genre}</td>
                            <td style={style.td}>{movie.director}</td>
                            <td style={style.td}>{movie.releaseDate}</td>
                            <td style={style.td}>
                                <button onClick={() => openUpdateModal(movie)} style={style.actionButton}>Edit</button>
                                <button onClick={() => handleDelete(movie.id)} style={{...style.actionButton, backgroundColor: '#dc3545'}}>Delete</button>
                            </td>
                        </tr>
                    ))}
                </tbody>
            </table>

            <MovieForm
                movie={editingMovie}
                isModalOpen={isModalOpen}
                onClose={closeModal}
                onSave={handleSave}
            />
        </div>
    );
}

// --- BASIC STYLING (FOR READABILITY) ---
const style = {
    padding: { padding: '20px' },
    headerBar: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' } as React.CSSProperties,
    table: { width: '100%', borderCollapse: 'collapse', marginTop: '20px' } as React.CSSProperties,
    th: { border: '1px solid #ddd', padding: '8px', textAlign: 'left', backgroundColor: '#f2f2f2' } as React.CSSProperties,
    td: { border: '1px solid #ddd', padding: '8px' } as React.CSSProperties,
    tr: { transition: 'background-color 0.2s' } as React.CSSProperties,
    createButton: { padding: '10px 20px', backgroundColor: '#007bff', color: 'white', border: 'none', borderRadius: '5px', cursor: 'pointer' } as React.CSSProperties,
    actionButton: { padding: '5px 10px', marginRight: '5px', backgroundColor: '#ffc107', color: 'white', border: 'none', borderRadius: '3px', cursor: 'pointer' } as React.CSSProperties,
    logoutButton: { padding: '10px 20px', backgroundColor: '#6c757d', color: 'white', border: 'none', borderRadius: '5px', cursor: 'pointer' } as React.CSSProperties,
};

const modalStyle = {
    overlay: {
        position: 'fixed',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        backgroundColor: 'rgba(0, 0, 0, 0.5)',
        display: 'flex',
        justifyContent: 'center',
        alignItems: 'center',
        zIndex: 1000,
    } as React.CSSProperties,
    content: {
        backgroundColor: 'white',
        padding: '30px',
        borderRadius: '8px',
        width: '400px',
        boxShadow: '0 4px 8px rgba(0, 0, 0, 0.2)',
    } as React.CSSProperties,
    form: {
        display: 'grid',
        gap: '10px',
    } as React.CSSProperties,
    buttonGroup: {
        marginTop: '20px',
        textAlign: 'right',
    } as React.CSSProperties,
};
let onUnauthorized = () => {};

// Called when a signed-in request gets a 401, i.e. the session expired.
export function setUnauthorizedHandler(handler) {
    onUnauthorized = handler;
}

// Sends `body` as JSON when given, and returns the parsed
// { success, message, ...data } response.
export async function api(url, { method = 'GET', body } = {}) {
    const options = { method };
    if (body !== undefined) {
        options.headers = { 'Content-Type': 'application/json' };
        options.body = JSON.stringify(body);
    }

    const response = await fetch(url, options);
    if (response.status === 401 && !url.startsWith('/auth/')) {
        onUnauthorized();
        throw new Error('Authentication required');
    }

    try {
        return await response.json();
    } catch {
        return { success: false, message: 'Something went wrong. Please try again.' };
    }
}

const express = require('express');
const app = express();
const cors = require('cors');
const multer = require('multer');
const path = require('path');
const port = process.env.PORT || 5000;
require('dotenv').config();
const cloudinary = require('cloudinary').v2;

const { CloudinaryStorage } = require('multer-storage-cloudinary');

// ✅ Cloudinary Configuration
cloudinary.config({
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
    api_key: process.env.CLOUDINARY_API_KEY,
    api_secret: process.env.CLOUDINARY_API_SECRET
});

// ✅ Cloudinary Storage for multer
const storage = new CloudinaryStorage({
    cloudinary: cloudinary,
    params: {
        folder: 'save-tree/volunteers',
        allowed_formats: ['jpg', 'jpeg', 'png'],
        resource_type: 'auto'
    },
});

const upload = multer({
    storage: storage,
    limits: { fileSize: 100 * 1024 * 1024 }, // 100MB limit
    fileFilter: (req, file, cb) => {
        const filetypes = /jpeg|jpg|png/;
        const extname = filetypes.test(path.extname(file.originalname).toLowerCase());
        const mimetype = filetypes.test(file.mimetype);

        if (extname && mimetype) {
            return cb(null, true);
        } else {
            cb(new Error('Error: Only images (JPEG/JPG/PNG) are allowed!'));
        }
    }
});

app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true })); // Add this to parse form data

const { MongoClient, ServerApiVersion, ObjectId } = require('mongodb');
const uri = "mongodb+srv://save-tree:HIkyKr34VFkDFHsc@cluster0.ej6qyrh.mongodb.net/?retryWrites=true&w=majority&appName=Cluster0";

const client = new MongoClient(uri, {
    serverApi: {
        version: ServerApiVersion.v1,
        strict: true,
        deprecationErrors: true,
    }
});

async function run() {
    try {
        await client.connect();
        const db = client.db('save-tree');
        const eventCollection = db.collection('events');
        const volunteerCollection = db.collection('volunteers');
        const AdminCollection = db.collection('admins');
        // GET endpoint to fetch a single event by ID
        app.get('/events/:id', async (req, res) => {
            try {
                const { id } = req.params;

                // Validate ID format
                if (!ObjectId.isValid(id)) {
                    return res.status(400).send('Invalid event ID format');
                }

                const event = await eventCollection.findOne({ _id: new ObjectId(id) });

                if (!event) {
                    return res.status(404).send('Event not found');
                }

                res.send(event);
            } catch (error) {
                console.error("Error fetching event:", error);
                res.status(500).send("Internal Server Error");
            }
        });
        // PATCH endpoint to update an event
        app.patch('/events/:id', async (req, res) => {
            try {
                const { id } = req.params;
                const updateData = req.body;

                // Validate ID format
                if (!ObjectId.isValid(id)) {
                    return res.status(400).send('Invalid event ID format');
                }

                const result = await eventCollection.updateOne(
                    { _id: new ObjectId(id) },
                    { $set: updateData }
                );

                if (result.matchedCount === 0) {
                    return res.status(404).send('Event not found');
                }

                res.send({
                    message: 'Event updated successfully',
                    modifiedCount: result.modifiedCount
                });
            } catch (error) {
                console.error("Error updating event:", error);
                res.status(500).send("Internal Server Error");
            }
        });

        // DELETE endpoint to delete an event
        app.delete('/events/:id', async (req, res) => {
            try {
                const { id } = req.params;

                // Validate ID format
                if (!ObjectId.isValid(id)) {
                    return res.status(400).send('Invalid event ID format');
                }

                const result = await eventCollection.deleteOne({ _id: new ObjectId(id) });

                if (result.deletedCount === 0) {
                    return res.status(404).send('Event not found');
                }

                res.send({
                    message: 'Event deleted successfully',
                    deletedCount: result.deletedCount
                });
            } catch (error) {
                console.error("Error deleting event:", error);
                res.status(500).send("Internal Server Error");
            }
        });

        // Get all events
        app.get('/events', async (req, res) => {
            try {
                const result = await eventCollection.find().toArray();
                res.send(result);
            } catch (error) {
                console.error("Error fetching events:", error);
                res.status(500).send("Internal Server Error");
            }
        });
        app.post('/events', async (req, res) => {
            try {
                const eventData = req.body;

                // Basic validation
                if (!eventData.name || !eventData.date || !eventData.organizer) {
                    return res.status(400).send("Required fields are missing");
                }

                // Create the full event object following your schema
                const newEvent = {
                    event: {
                        name: eventData.name,
                        date: eventData.date,
                        organizer: eventData.organizer,
                        location: eventData.location ? JSON.parse(eventData.location) : { district: '', venue: '' },
                        description: eventData.description || '',
                        purpose: eventData.purpose || '',
                        message: eventData.message || '',
                        image_urls: eventData.image_urls || [],
                        activities: eventData.activities || [],
                        participants: eventData.participants || "",
                        outcome: eventData.outcome || "",
                        call_to_action: eventData.call_to_action || ""
                    }
                };

                const result = await eventCollection.insertOne(newEvent);

                res.status(201).send({
                    success: true,
                    insertedId: result.insertedId,
                    event: newEvent
                });
            } catch (error) {
                console.error("Error creating event:", error);
                res.status(500).send("Internal Server Error");
            }
        });


        app.post('/admin/register', async (req, res) => {
            try {
                const { name, email, password, role } = req.body;

                // Check if admin already exists
                const existingAdmin = await AdminCollection.findOne({ email });
                if (existingAdmin) {
                    return res.status(400).send('Admin already exists with this email');
                }

                // Hash password (you should use bcrypt in production)
                const hashedPassword = password; // In production: await bcrypt.hash(password, 10);

                // Create new admin
                const newAdmin = {
                    name,
                    email,
                    password: hashedPassword,
                    role: role || 'admin',
                    createdAt: new Date(),
                    lastLogin: null
                };

                const result = await AdminCollection.insertOne(newAdmin);

                // Omit password in response
                const adminData = { ...newAdmin };
                delete adminData.password;

                res.status(201).send({
                    message: 'Admin registered successfully',
                    admin: adminData,
                    insertedId: result.insertedId
                });
            } catch (error) {
                console.error("Error in admin registration:", error);
                res.status(500).send("Internal Server Error");
            }
        });

        app.post('/adminlogin', async (req, res) => {
            try {
                const { email, password } = req.body;

                // Find admin by email
                const admin = await AdminCollection.findOne({ email });
                if (!admin) {
                    return res.status(401).send('Invalid credentials');
                }

                // Verify password (in production: use bcrypt.compare)
                const isPasswordValid = (password === admin.password); // In production: await bcrypt.compare(password, admin.password);
                if (!isPasswordValid) {
                    return res.status(401).send('Invalid credentials');
                }

                // Update last login
                await AdminCollection.updateOne(
                    { _id: admin._id },
                    { $set: { lastLogin: new Date() } }
                );

                // Omit password in response
                const adminData = { ...admin };
                delete adminData.password;

                // In production: Generate JWT token here
                const token = 'generated-jwt-token'; // Replace with actual JWT generation

                res.send({
                    message: 'Login successful',
                    admin: adminData,
                    token
                });
            } catch (error) {
                console.error("Error in admin login:", error);
                res.status(500).send("Internal Server Error");
            }
        });

        // POST endpoint for volunteer registration
        app.post('/volunteers', upload.single('photo'), async (req, res) => {
            try {
                // Parse the text fields from the form data
                const {
                    fullName,
                    age,
                    gender,
                    phone,
                    email,
                    division,
                    district,
                    education,
                    motivation,
                    experience,
                    experienceDetails,
                    availability,
                    facebook
                } = req.body;

                // Basic validation
                if (!fullName || !age || !gender || !phone || !email || !division || !education || !motivation || !experience || !availability) {
                    return res.status(400).json({
                        success: false,
                        message: 'All required fields must be provided'
                    });
                }

                // Create new volunteer document
                const newVolunteer = {
                    fullName,
                    age: parseInt(age),
                    gender,
                    phone,
                    email,
                    division,
                    district,
                    education,
                    motivation,
                    experience,
                    availability,
                    createdAt: new Date()
                };

                // Add conditional fields
                if (experience === 'Yes' && experienceDetails) {
                    newVolunteer.experienceDetails = experienceDetails;
                }
                if (facebook) {
                    newVolunteer.facebook = facebook;
                }
                if (req.file) {
                    newVolunteer.photo = req.file.path;
                }

                // Insert into MongoDB
                const result = await volunteerCollection.insertOne(newVolunteer);

                res.status(201).json({
                    success: true,
                    message: 'Volunteer registration successful!',
                    data: { ...newVolunteer, _id: result.insertedId }
                });

            } catch (error) {
                console.error('Registration error:', error);
                res.status(500).json({
                    success: false,
                    message: 'An error occurred during registration',
                    error: error.message
                });
            }
        });

        app.patch('/volunteers/:id', async (req, res) => {
            try {
                const { id } = req.params;
                const { availability } = req.body;

                const result = await volunteerCollection.updateOne(
                    { _id: new ObjectId(id) },
                    { $set: { availability } }
                );

                if (result.modifiedCount === 0) {
                    return res.status(404).send('Volunteer not found or no changes made');
                }

                res.send({ success: true });
            } catch (error) {
                console.error('Error updating volunteer:', error);
                res.status(500).send('Internal Server Error');
            }
        });
        app.delete('/volunteers/:id', async (req, res) => {
            try {
                const { id } = req.params;

                // If you're using MongoDB with ObjectId
                const result = await volunteerCollection.deleteOne({ _id: new ObjectId(id) });

                if (result.deletedCount === 0) {
                    return res.status(404).send('Volunteer not found');
                }

                res.send({ success: true, message: 'Volunteer deleted successfully' });
            } catch (error) {
                console.error('Error deleting volunteer:', error);
                res.status(500).send('Internal Server Error');
            }
        });

        // GET endpoint to fetch volunteers (with optional filtering)
        app.get('/volunteers', async (req, res) => {
            try {
                // Extract query parameters for filtering
                const {
                    division,
                    district,
                    experience,
                    availability,
                    page = 1,
                    limit = 10
                } = req.query;

                // Build filter object based on query parameters
                const filter = {};

                if (division) filter.division = division;
                if (district) filter.district = district;
                if (experience) filter.experience = experience;
                if (availability) filter.availability = availability;

                // Calculate pagination values
                const skip = (page - 1) * limit;

                // Fetch volunteers with pagination and filtering
                const volunteers = await volunteerCollection.find(filter)
                    .skip(skip)
                    .limit(parseInt(limit))
                    .sort({ createdAt: -1 }) // Sort by newest first
                    .toArray();

                // Get total count for pagination info
                const total = await volunteerCollection.countDocuments(filter);

                res.status(200).json({
                    success: true,
                    message: 'Volunteers retrieved successfully',
                    data: volunteers,
                    pagination: {
                        total,
                        page: parseInt(page),
                        limit: parseInt(limit),
                        totalPages: Math.ceil(total / limit)
                    }
                });

            } catch (error) {
                console.error('Error fetching volunteers:', error);
                res.status(500).json({
                    success: false,
                    message: 'An error occurred while fetching volunteers',
                    error: error.message
                });
            }
        });

        // GET endpoint to fetch a single volunteer by ID
        app.get('/volunteers/:id', async (req, res) => {
            try {
                const { id } = req.params;

                // Validate ID format if using MongoDB ObjectId
                if (!ObjectId.isValid(id)) {
                    return res.status(400).json({
                        success: false,
                        message: 'Invalid volunteer ID format'
                    });
                }

                const volunteer = await volunteerCollection.findOne({ _id: new ObjectId(id) });

                if (!volunteer) {
                    return res.status(404).json({
                        success: false,
                        message: 'Volunteer not found'
                    });
                }

                res.status(200).json({
                    success: true,
                    message: 'Volunteer retrieved successfully',
                    data: volunteer
                });

            } catch (error) {
                console.error('Error fetching volunteer:', error);
                res.status(500).json({
                    success: false,
                    message: 'An error occurred while fetching the volunteer',
                    error: error.message
                });
            }
        });

    } catch (error) {
        console.error('Database connection error:', error);
    }
}
run().catch(console.dir);

app.get('/', (req, res) => {
    res.send('Save Tree is running');
});

app.listen(port, () => {
    console.log(`Save Tree is running on port ${port}`);
});
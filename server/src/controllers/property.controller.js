const pool = require("../config/db");

const buildImageUrl = (req, imageUrl) => {
  if (!imageUrl) return null;
  if (imageUrl.startsWith("http")) return imageUrl;
  const host = req.get("host");
  return `${req.protocol}://${host}/hotel_photos/${imageUrl}`;
};

const getApprovedProperties = async (req, res) => {
  try {
    // Public listing: only show approved + active payment status
    const [properties] = await pool.query(
      `SELECT 
        p.id,
        p.name,
        p.city,
        p.district,
        p.address,
        p.description,
        p.property_type,
        p.logo_url,
        p.theme_color,
        p.status,
        p.created_at,
        (SELECT image_url FROM property_photos 
         WHERE property_id = p.id
         ORDER BY is_main DESC, id ASC
         LIMIT 1) as main_image_url,
        (SELECT MIN(price_per_night) 
         FROM rooms 
         WHERE property_id = p.id 
         AND available_rooms > 0) AS starting_price
      FROM properties p
      WHERE p.status = 'approved'
        AND p.registration_payment_status = 'Paid'
        AND p.monthly_payment_status IN ('Paid','Free Trial')
      ORDER BY p.created_at DESC`
    );

    // Process image URLs
    const processedProperties = properties.map(property => ({
      ...property,
      main_image_url: buildImageUrl(req, property.main_image_url),
      logo_url: buildImageUrl(req, property.logo_url)
    }));

    return res.status(200).json({ 
      success: true, 
      count: processedProperties.length,
      data: processedProperties 
    });
  } catch (error) {
    console.error("getApprovedProperties error:", error);
    return res.status(500).json({ 
      success: false, 
      message: "Failed to load properties", 
      error: error.message 
    });
  }
};

const getApprovedPropertyById = async (req, res) => {
  try {
    const { id } = req.params;

    // Get property details
    const [properties] = await pool.query(
      `SELECT 
        p.*,
        (SELECT image_url FROM property_photos 
         WHERE property_id = p.id
         ORDER BY is_main DESC, id ASC
         LIMIT 1) as main_image_url
      FROM properties p
      WHERE p.id = ?`,
      [id]
    );

    if (properties.length === 0) {
      return res.status(404).json({ 
        success: false, 
        message: "Property not found" 
      });
    }

    const property = properties[0];

    // Check visibility
    const isApproved = property.status === "approved";
    const isRegistrationPaid = property.registration_payment_status === "Paid";
    const isMonthlyActive = ["Paid", "Free Trial"].includes(property.monthly_payment_status);
    const isPubliclyVisible = isApproved && isRegistrationPaid && isMonthlyActive;

    if (!isPubliclyVisible) {
      return res.status(403).json({ 
        success: false,
        message: "Property not approved or payment is not active",
        details: { isApproved, isRegistrationPaid, isMonthlyActive }
      });
    }

    // Get rooms with their photos - FIXED QUERY
    const [rooms] = await pool.query(
      `SELECT 
        r.id,
        r.property_id,
        r.room_type,
        r.capacity,
        r.base_occupancy,
        r.price_per_night,
        r.extra_person_price,
        r.price_per_day,
        r.total_rooms,
        r.available_rooms,
        r.created_at
      FROM rooms r
      WHERE r.property_id = ? AND r.total_rooms > 0
      ORDER BY r.price_per_night ASC`,
      [id]
    );

    // Get photos for each room separately
    const roomsWithPhotos = [];
    
    for (const room of rooms) {
      // Get all photos for this specific room
      const [roomPhotos] = await pool.query(
        `SELECT id, image_url, is_main 
         FROM room_photos 
         WHERE room_id = ?
         ORDER BY is_main DESC, id ASC`,
        [room.id]
      );
      
      // Process photo URLs - ensure they work
      const processedPhotos = roomPhotos.map(photo => {
        let imageUrl = photo.image_url;
        
        // If no image URL, use fallback based on room type
        if (!imageUrl) {
          const fallbacks = {
            'Standard': 'https://images.unsplash.com/photo-1566665797739-1674de7a421a',
            'Deluxe': 'https://images.unsplash.com/photo-1590490360182-c33d57733427',
            'Executive': 'https://images.unsplash.com/photo-1582719478250-c89cae4dc85b',
            'Suite': 'https://images.unsplash.com/photo-1631049307264-da0ec9d70304'
          };
          imageUrl = fallbacks[room.room_type.split(' ')[0]] || 
                     'https://images.unsplash.com/photo-1566073771259-6a8506099945';
        }
        
        // Convert relative paths to full URLs
        if (imageUrl && !imageUrl.startsWith('http')) {
          imageUrl = `http://localhost:5000/hotel_photos/${imageUrl}`;
        }
        
        return {
          id: photo.id,
          image_url: imageUrl,
          is_main: photo.is_main
        };
      });
      
      // Find main photo or use first photo
      const mainPhoto = processedPhotos.find(p => p.is_main === 1) || processedPhotos[0];
      
      // Ensure we always have at least one photo
      if (processedPhotos.length === 0) {
        const fallbackUrl = room.room_type.includes('Standard') 
          ? 'https://images.unsplash.com/photo-1566665797739-1674de7a421a'
          : room.room_type.includes('Deluxe')
          ? 'https://images.unsplash.com/photo-1590490360182-c33d57733427'
          : 'https://images.unsplash.com/photo-1582719478250-c89cae4dc85b';
        
        processedPhotos.push({
          id: null,
          image_url: fallbackUrl,
          is_main: 1
        });
      }
      
      roomsWithPhotos.push({
        id: room.id,
        property_id: room.property_id,
        room_type: room.room_type,
        capacity: room.capacity,
        base_occupancy: room.base_occupancy,
        price_per_night: room.price_per_night,
        extra_person_price: room.extra_person_price,
        price_per_day: room.price_per_day,
        total_rooms: room.total_rooms,
        available_rooms: room.available_rooms,
        main_photo: mainPhoto?.image_url || processedPhotos[0]?.image_url,
        photos: processedPhotos,
        photo_count: processedPhotos.length
      });
    }

    // Get property photos
    const [photos] = await pool.query(
      `SELECT id, image_url, is_main 
       FROM property_photos 
       WHERE property_id = ? 
       ORDER BY is_main DESC, created_at DESC`,
      [id]
    );

    const processedPropertyPhotos = photos.map(photo => ({
      id: photo.id,
      image_url: photo.image_url && photo.image_url.startsWith('http')
        ? photo.image_url
        : photo.image_url
          ? `http://localhost:5000/hotel_photos/${photo.image_url}`
          : null,
      is_main: photo.is_main
    }));

    const [policies] = await pool.query(
      `SELECT * FROM property_policies WHERE property_id = ?`,
      [id]
    );

    return res.status(200).json({ 
      success: true, 
      data: { 
        ...property,
        logo_url: buildImageUrl(req, property.logo_url),
        main_image_url: property.main_image_url && property.main_image_url.startsWith('http')
          ? property.main_image_url
          : property.main_image_url
            ? `http://localhost:5000/hotel_photos/${property.main_image_url}`
            : null,
        rooms: roomsWithPhotos, 
        policies: policies[0] || null, 
        photos: processedPropertyPhotos,
        stats: {
          totalRooms: roomsWithPhotos.reduce((sum, room) => sum + (Number(room.total_rooms) || 0), 0),
          availableRooms: roomsWithPhotos.reduce((sum, room) => sum + (Number(room.available_rooms) || 0), 0),
          roomTypes: roomsWithPhotos.length
        }
      } 
    });
  } catch (error) {
    console.error("Get approved property by id error:", error);
    return res.status(500).json({ 
      success: false, 
      message: "Failed to load property details",
      error: error.message 
    });
  }
};

const getApprovedPropertyRooms = async (req, res) => {
  try {
    const { id } = req.params;

    // First verify property is approved and payment active
    const [properties] = await pool.query(
      `SELECT id FROM properties 
       WHERE id = ? 
       AND status = 'approved'
       AND registration_payment_status = 'Paid'
       AND monthly_payment_status IN ('Paid', 'Free Trial')`,
      [id]
    );

    if (properties.length === 0) {
      return res.status(404).json({ 
        success: false, 
        message: "Property not found, not approved, or payment is not active" 
      });
    }

    // Get rooms
    const [rooms] = await pool.query(
      `SELECT 
        r.*
      FROM rooms r
      WHERE r.property_id = ?
      ORDER BY r.price_per_night ASC`,
      [id]
    );

    const processedRooms = [];
    
    for (const room of rooms) {
      // Get all photos for this specific room
      const [roomPhotos] = await pool.query(
        `SELECT id, image_url, is_main 
         FROM room_photos 
         WHERE room_id = ?
         ORDER BY is_main DESC, id ASC`,
        [room.id]
      );
      
      const processedPhotos = roomPhotos.map(photo => {
        let imageUrl = photo.image_url;
        
        // If no image URL, use fallback based on room type
        if (!imageUrl) {
          const fallbacks = {
            'Standard': 'https://images.unsplash.com/photo-1566665797739-1674de7a421a',
            'Deluxe': 'https://images.unsplash.com/photo-1590490360182-c33d57733427',
            'Executive': 'https://images.unsplash.com/photo-1582719478250-c89cae4dc85b',
            'Suite': 'https://images.unsplash.com/photo-1631049307264-da0ec9d70304'
          };
          const typeKey = room.room_type.split(' ')[0];
          imageUrl = fallbacks[typeKey] || 'https://images.unsplash.com/photo-1566073771259-6a8506099945';
        }
        
        return {
          id: photo.id,
          image_url: buildImageUrl(req, imageUrl),
          is_main: photo.is_main
        };
      });
      
      // Ensure we always have at least one photo (fallback)
      if (processedPhotos.length === 0) {
        const rt = (room.room_type || "").toLowerCase();
        const fallbackUrl = rt.includes('standard') 
          ? 'https://images.unsplash.com/photo-1566665797739-1674de7a421a'
          : rt.includes('deluxe')
          ? 'https://images.unsplash.com/photo-1590490360182-c33d57733427'
          : rt.includes('executive') || rt.includes('suite')
          ? 'https://images.unsplash.com/photo-1582719478250-c89cae4dc85b'
          : 'https://images.unsplash.com/photo-1566073771259-6a8506099945';
        
        processedPhotos.push({
          id: null,
          image_url: fallbackUrl,
          is_main: 1
        });
      }
      
      const mainPhoto = processedPhotos.find(p => p.is_main === 1) || processedPhotos[0];

      processedRooms.push({
        ...room,
        // Multi-field compatibility for frontend
        main_photo: mainPhoto?.image_url,
        main_image: mainPhoto?.image_url,
        image_url: mainPhoto?.image_url,
        photos: processedPhotos,
        photo_count: processedPhotos.length
      });
    }

    return res.status(200).json({ 
      success: true, 
      count: processedRooms.length, 
      data: processedRooms 
    });
  } catch (error) {
    console.error("getApprovedPropertyRooms error:", error);
    return res.status(500).json({ 
      success: false, 
      message: "Failed to load rooms",
      error: error.message 
    });
  }
};

const getPropertyPhotos = async (req, res) => {
  try {
    const { id } = req.params;
    
    const [images] = await pool.query(
      `SELECT id, image_url, is_main 
       FROM property_photos 
       WHERE property_id = ? 
       ORDER BY is_main DESC, id ASC`,
      [id]
    );
    
    // Convert relative paths to full URLs
    const processedImages = images.map(img => ({
      id: img.id,
      image_url: buildImageUrl(req, img.image_url),
      is_main: img.is_main
    }));
    
    return res.status(200).json({ 
      success: true, 
      count: processedImages.length,
      data: processedImages 
    });
  } catch (error) {
    console.error("getPropertyPhotos error:", error);
    return res.status(500).json({ 
      success: false, 
      message: error.message 
    });
  }
};

const debugRoomPhotos = async (req, res) => {
  try {
    const { id } = req.params;
    
    // Get all rooms for the property
    const [rooms] = await pool.query(
      `SELECT id, room_type FROM rooms WHERE property_id = ?`,
      [id]
    );
    
    const debugData = [];
    
    for (const room of rooms) {
      const [photos] = await pool.query(
        `SELECT * FROM room_photos WHERE room_id = ?`,
        [room.id]
      );
      
      debugData.push({
        room_id: room.id,
        room_type: room.room_type,
        photo_count: photos.length,
        photos: photos.map(p => ({
          id: p.id,
          image_url: p.image_url,
          is_main: p.is_main,
          full_url: buildImageUrl(req, p.image_url)
        }))
      });
    }
    
    res.json({
      success: true,
      property_id: id,
      rooms: debugData
    });
  } catch (error) {
    res.status(500).json({ 
      success: false, 
      error: error.message 
    });
  }
};

module.exports = {
  getApprovedProperties,
  getApprovedPropertyById,
  getApprovedPropertyRooms,
  getPropertyPhotos,
  debugRoomPhotos,
};
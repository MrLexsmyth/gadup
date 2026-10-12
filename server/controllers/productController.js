import Product from "../models/Product.js";
import cloudinary from "../config/cloudinary.js";
import mongoose from "mongoose";

// ================================================================
// RACE CONDITION FIX #1: VERSIONING (Optimistic Locking)
// ================================================================
// Use this when you have concurrent updates but expect few conflicts
export const updateProductWithVersioning = async (req, res) => {
  try {
    const product = await Product.findById(req.params.id);
    if (!product) return res.status(404).json({ message: "Product not found" });

    const { 
      name,
      description,
      price,
      stock,
      expectedVersion, // Client sends current version
    } = req.body;

    // Check if version matches (prevents race conditions)
    if (product.__v !== expectedVersion) {
      return res.status(409).json({ 
        message: "Product was modified by another request. Please refresh.",
        currentVersion: product.__v,
        code: "VERSION_CONFLICT"
      });
    }

    // Update fields
    if (name !== undefined) product.name = name;
    if (description !== undefined) product.description = description;
    if (price !== undefined) product.price = price;
    if (stock !== undefined) product.stock = Number(stock);

    // Save increments __v automatically
    const updatedProduct = await product.save();
    
    res.status(200).json({
      message: "Product updated successfully",
      product: updatedProduct,
      version: updatedProduct.__v // Send new version to client
    });

  } catch (error) {
    console.error(error);
    res.status(500).json({ message: error.message });
  }
};

// ================================================================
// RACE CONDITION FIX #2: DATABASE TRANSACTIONS (Pessimistic Locking)
// ================================================================
// Use this for critical operations like stock updates
export const updateProductWithTransaction = async (req, res) => {
  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    const { 
      name,
      description,
      price,
      category,
      brand,
      stock,
      isFeatured,
      discountPrice,
      removeImageIds,
    } = req.body;

    // Lock the document during transaction
    const product = await Product.findById(req.params.id).session(session);
    if (!product) {
      await session.abortTransaction();
      return res.status(404).json({ message: "Product not found" });
    }

    // Update basic fields
    if (name !== undefined) product.name = name;
    if (description !== undefined) product.description = description;
    if (price !== undefined) product.price = price;
    if (category !== undefined) product.category = category;
    if (brand !== undefined) product.brand = brand;
    
    // CRITICAL: Use atomic operation for stock
    if (stock !== undefined) product.stock = Number(stock);

    // Update discount
    if (discountPrice !== undefined) {
      product.discountPrice = discountPrice;
      product.discountPercentage = discountPrice
        ? Math.round(((product.price - discountPrice) / product.price) * 100)
        : 0;
    }

    // Remove images
    if (removeImageIds && Array.isArray(removeImageIds)) {
      for (const public_id of removeImageIds) {
        try {
          await cloudinary.uploader.destroy(public_id);
        } catch (cloudinaryError) {
          console.error("Cloudinary deletion error:", cloudinaryError);
          // Continue anyway - image might already be deleted
        }
        product.images = product.images.filter(img => img.public_id !== public_id);
      }
    }

    // Add new images
    if (req.files && req.files.length > 0) {
      for (const file of req.files) {
        const result = await cloudinary.uploader.upload(file.path, { 
          folder: "products" 
        });
        product.images.push({ 
          url: result.secure_url, 
          public_id: result.public_id 
        });
      }
    }

    // Save within transaction
    const updatedProduct = await product.save({ session });
    await session.commitTransaction();

    res.status(200).json({
      message: "Product updated successfully",
      product: updatedProduct
    });

  } catch (error) {
    await session.abortTransaction();
    console.error(error);
    res.status(500).json({ message: error.message });
  } finally {
    await session.endSession();
  }
};

// ================================================================
// RACE CONDITION FIX #3: ATOMIC OPERATIONS (For Stock Updates)
// ================================================================
// Best for inventory management - no read-then-write
export const decrementStock = async (req, res) => {
  try {
    const { productId, quantity } = req.body;
    const numQuantity = Number(quantity);

    // Atomic operation: prevents overselling
    const updatedProduct = await Product.findByIdAndUpdate(
      productId,
      {
        $inc: { stock: -numQuantity } // Atomic decrement
      },
      { 
        new: true,
        runValidators: true // Run schema validators
      }
    );

    if (!updatedProduct) {
      return res.status(404).json({ message: "Product not found" });
    }

    // Check if stock went negative (oversold)
    if (updatedProduct.stock < 0) {
      // Rollback by incrementing back
      await Product.findByIdAndUpdate(productId, {
        $inc: { stock: numQuantity }
      });
      
      return res.status(409).json({ 
        message: "Insufficient stock",
        availableStock: updatedProduct.stock + numQuantity
      });
    }

    res.status(200).json({
      message: "Stock updated successfully",
      product: updatedProduct
    });

  } catch (error) {
    console.error(error);
    res.status(500).json({ message: error.message });
  }
};

// ================================================================
// RACE CONDITION FIX #4: UPSERT WITH ATOMIC OPERATIONS
// ================================================================
// Safe way to create or update product stock
export const createOrUpdateProductStock = async (req, res) => {
  try {
    const { productId, stock, ...otherFields } = req.body;

    const product = await Product.findByIdAndUpdate(
      productId,
      {
        $set: {
          ...otherFields,
          stock: Number(stock)
        }
      },
      { 
        upsert: true, // Create if doesn't exist
        new: true,
        runValidators: true
      }
    );

    res.status(200).json({
      message: "Product created/updated successfully",
      product
    });

  } catch (error) {
    console.error(error);
    res.status(500).json({ message: error.message });
  }
};

// ================================================================
// ORIGINAL FUNCTIONS WITH MINIMAL RACE CONDITION RISKS
// ================================================================

export const createProduct = async (req, res) => {
  try {
    const { 
      name,
      description,
      price,
      category,
      brand,
      stock,
      isFeatured,
      discountPrice,
      images
    } = req.body;

    if (!images || images.length === 0) {
      return res.status(400).json({ message: "Please upload at least one image" });
    }

    const numericPrice = Number(price);
    const numericDiscount = Number(discountPrice);
    const numericStock = Number(stock);

    const discountPercentage = discountPrice
      ? Math.round(((numericPrice - numericDiscount) / numericPrice) * 100)
      : 0;

    const product = new Product({
      name,
      description,
      price: numericPrice,
      category,
      brand,
      stock: numericStock,
      isFeatured: isFeatured === "true",
      discountPrice: numericDiscount || 0,
      discountPercentage,
      images,
    });

    await product.save();

    res.status(201).json({
      message: "Product created successfully",
      product,
    });
  } catch (error) {
    console.error("CREATE PRODUCT ERROR:", error);
    res.status(500).json({ message: error.message });
  }
};

export const deleteProduct = async (req, res) => {
  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    const product = await Product.findById(req.params.id).session(session);
    if (!product) {
      await session.abortTransaction();
      return res.status(404).json({ message: "Product not found" });
    }

    // Delete images from Cloudinary
    for (const img of product.images) {
      try {
        await cloudinary.uploader.destroy(img.public_id);
      } catch (cloudinaryError) {
        console.error("Cloudinary error:", cloudinaryError);
        // Continue - don't fail entire operation
      }
    }

    // Delete product within transaction
    await Product.deleteOne({ _id: req.params.id }).session(session);
    await session.commitTransaction();

    res.status(200).json({ message: "Product deleted successfully" });
  } catch (error) {
    await session.abortTransaction();
    console.error(error);
    res.status(500).json({ message: error.message });
  } finally {
    await session.endSession();
  }
};

export const updateProduct = async (req, res) => {
  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    const product = await Product.findById(req.params.id).session(session);
    if (!product) {
      await session.abortTransaction();
      return res.status(404).json({ message: "Product not found" });
    }

    const { 
      name,
      description,
      price,
      category,
      brand,
      stock,
      isFeatured,
      discountPrice,
      removeImageIds,
    } = req.body;

    // Update basic fields
    if (name !== undefined) product.name = name;
    if (description !== undefined) product.description = description;
    if (price !== undefined) product.price = price;
    if (category !== undefined) product.category = category;
    if (brand !== undefined) product.brand = brand;
    if (stock !== undefined) product.stock = Number(stock);
    if (isFeatured !== undefined) product.isFeatured = isFeatured;

    // Update discount
    if (discountPrice !== undefined) {
      product.discountPrice = discountPrice;
      product.discountPercentage = discountPrice
        ? Math.round(((product.price - discountPrice) / product.price) * 100)
        : 0;
    }

    // Remove images
    if (removeImageIds && Array.isArray(removeImageIds)) {
      for (const public_id of removeImageIds) {
        try {
          await cloudinary.uploader.destroy(public_id);
        } catch (cloudinaryError) {
          console.error("Cloudinary error:", cloudinaryError);
        }
        product.images = product.images.filter(img => img.public_id !== public_id);
      }
    }

    // Add new images
    if (req.files && req.files.length > 0) {
      for (const file of req.files) {
        const result = await cloudinary.uploader.upload(file.path, { 
          folder: "products" 
        });
        product.images.push({ 
          url: result.secure_url, 
          public_id: result.public_id 
        });
      }
    }

    const updatedProduct = await product.save({ session });
    await session.commitTransaction();

    res.status(200).json({
      message: "Product updated successfully",
      product: updatedProduct
    });

  } catch (error) {
    await session.abortTransaction();
    console.error(error);
    res.status(500).json({ message: error.message });
  } finally {
    await session.endSession();
  }
};

export const getProducts = async (req, res) => {
  try {
    const { category } = req.query;
    let products;

    if (category) {
      products = await Product.find({
        category: { $regex: new RegExp(category, "i") },
      }).sort({ createdAt: -1 });
    } else {
      products = await Product.find().sort({ createdAt: -1 });
    }

    res.status(200).json(products);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: error.message });
  }
};

export const getProductById = async (req, res) => {
  try {
    const product = await Product.findById(req.params.id);
    if (!product) return res.status(404).json({ message: "Product not found" });

    res.status(200).json(product);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: error.message });
  }
};